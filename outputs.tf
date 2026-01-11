# =============================================================================
# Outputs for External Event Receiver
# =============================================================================

output "aws_region" {
  description = "AWS region where resources are deployed"
  value       = data.aws_region.current.region
}


output "webhook_base_url" {
  description = "The base URL endpoint for the webhook (Lambda Function URL)"
  value       = aws_lambda_function_url.webhook.function_url
}

output "webhook_endpoints" {
  description = "The full webhook URLs for each configured Resend account"
  value = {
    for account_name in keys(nonsensitive(var.resend_accounts)) :
    account_name => "${trimsuffix(aws_lambda_function_url.webhook.function_url, "/")}/resend/${account_name}"
  }
}

output "lambda_function_name" {
  description = "The name of the Lambda function"
  value       = aws_lambda_function.webhook_handler.function_name
}

output "lambda_function_arn" {
  description = "The ARN of the Lambda function"
  value       = aws_lambda_function.webhook_handler.arn
}

output "sns_topic_arn" {
  description = "The ARN of the SNS topic"
  value       = aws_sns_topic.event_notifications.arn
}

output "sns_topic_name" {
  description = "The name of the SNS topic"
  value       = aws_sns_topic.event_notifications.name
}

output "cloudwatch_log_group_lambda" {
  description = "The CloudWatch log group for Lambda function"
  value       = aws_cloudwatch_log_group.lambda_logs.name
}
