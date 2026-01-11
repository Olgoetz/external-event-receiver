# =============================================================================
# External Event Receiver - Terraform Configuration
#
# This configuration deploys:
# - Lambda function to handle webhook events with Function URL
# - SNS topic with email subscribers
# - CloudWatch log group with 14-day retention
# - Required IAM roles and policies
# =============================================================================

terraform {
  required_version = ">= 1.14.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2"
    }
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = var.default_tags
  }
}

# =============================================================================
# Data Sources
# =============================================================================

# tflint-ignore: terraform_unused_declarations
data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

# =============================================================================
# SNS Topic for Event Notifications
# =============================================================================


resource "aws_sns_topic" "event_notifications" {
  name         = "${var.project_name}-notifications"
  display_name = "Alert Receiver Notifications"
  tags = {
    Name = "${var.project_name}-notifications"
  }
  kms_master_key_id = "alias/aws/sns"
}

# SNS Topic Policy - allows Lambda to publish
resource "aws_sns_topic_policy" "event_notifications" {
  arn = aws_sns_topic.event_notifications.arn

  policy = jsonencode({
    Version = "2012-10-17"
    Id      = "LambdaPublishPolicy"
    Statement = [
      {
        Sid    = "AllowLambdaPublish"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
        Action   = "sns:Publish"
        Resource = aws_sns_topic.event_notifications.arn
        Condition = {
          ArnLike = {
            "aws:SourceArn" = aws_lambda_function.webhook_handler.arn
          }
        }
      }
    ]
  })
}

# Email subscriptions for SNS topic
resource "aws_sns_topic_subscription" "email_subscriptions" {
  for_each = toset(var.email_subscribers)

  topic_arn = aws_sns_topic.event_notifications.arn
  protocol  = "email"
  endpoint  = each.value
}

# =============================================================================
# Lambda Function
# =============================================================================

# Package the Lambda function code
data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/lambda"
  output_path = "${path.module}/.terraform/lambda_function.zip"
}

# IAM role for Lambda execution
resource "aws_iam_role" "lambda_execution" {
  name = "${var.project_name}-lambda-execution-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })

  tags = {
    Name = "${var.project_name}-lambda-execution-role"
  }
}

# IAM policy for Lambda to write logs
resource "aws_iam_role_policy" "lambda_logging" {
  name = "${var.project_name}-lambda-logging"
  role = aws_iam_role.lambda_execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "${aws_cloudwatch_log_group.lambda_logs.arn}:*"
      }
    ]
  })
}

# IAM policy for Lambda to publish to SNS
resource "aws_iam_role_policy" "lambda_sns" {
  name = "${var.project_name}-lambda-sns"
  role = aws_iam_role.lambda_execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "sns:Publish"
        ]
        Resource = aws_sns_topic.event_notifications.arn
      }
    ]
  })
}

# CloudWatch Log Group with 14-day retention
resource "aws_cloudwatch_log_group" "lambda_logs" {
  name              = "/aws/lambda/${var.project_name}-webhook-handler"
  retention_in_days = 14

  tags = {
    Name = "${var.project_name}-lambda-logs"
  }
}

# Lambda function
resource "aws_lambda_function" "webhook_handler" {
  function_name = "${var.project_name}-webhook-handler"
  description   = "Handles external webhook events and publishes to SNS"
  role          = aws_iam_role.lambda_execution.arn
  handler       = "index.handler"
  runtime       = "nodejs24.x"
  timeout       = 30
  memory_size   = 128

  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256

  environment {
    variables = {
      RESEND_ACCOUNTS = jsonencode(var.resend_accounts)
      SNS_TOPIC_ARN   = aws_sns_topic.event_notifications.arn
    }
  }

  # Ensure log group is created before Lambda
  depends_on = [
    aws_cloudwatch_log_group.lambda_logs,
    aws_iam_role_policy.lambda_logging
  ]

  tags = {
    Name = "${var.project_name}-webhook-handler"
  }
}

# =============================================================================
# Lambda Function URL
# =============================================================================

# Lambda Function URL for public webhook access
resource "aws_lambda_function_url" "webhook" {
  function_name      = aws_lambda_function.webhook_handler.function_name
  authorization_type = "NONE" # Public access - we validate via signature

  cors {
    allow_origins = var.cors_allowed_origins
    allow_methods = ["POST"]
    allow_headers = ["Content-Type", "Svix-Id", "Svix-Timestamp", "Svix-Signature"]
    max_age       = 300
  }
}
