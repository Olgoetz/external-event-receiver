# External Event Receiver

[![Terraform](https://img.shields.io/badge/Terraform-%3E%3D1.14.0-blueviolet)](https://www.terraform.io/)
[![AWS Provider](https://img.shields.io/badge/AWS%20Provider-~%3E%206.0-orange)](https://registry.terraform.io/providers/hashicorp/aws/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A serverless webhook receiver for processing external events from services like [Resend](https://resend.com). Built with AWS Lambda, Lambda Function URLs, and SNS for email notifications.

## Features

- 🔐 **Secure webhook verification** using Svix (Resend's signature verification library)
- 📧 **Email notifications** via SNS to configured subscribers
- 🏷️ **Multi-account support** with path-based routing (`/resend/{accountName}`)
- 📊 **CloudWatch logging** with 14-day retention
- 🚀 **Serverless architecture** using Lambda Function URLs (no API Gateway needed)
- ✅ **Infrastructure as Code** with Terraform

## Architecture

```
┌─────────────┐     ┌──────────────────────┐     ┌─────────────┐     ┌─────────────┐
│   Resend    │────▶│  Lambda Function URL │────▶│    SNS      │────▶│   Email     │
│  Webhooks   │     │  /resend/{account}   │     │   Topic     │     │ Subscribers │
└─────────────┘     └──────────────────────┘     └─────────────┘     └─────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │   CloudWatch     │
                    │      Logs        │
                    └──────────────────┘
```

## Prerequisites

- [Terraform](https://www.terraform.io/downloads) >= 1.14.0
- [AWS CLI](https://aws.amazon.com/cli/) configured with appropriate credentials
- [Node.js](https://nodejs.org/) >= 24.x (for local development)
- [Pre-commit](https://pre-commit.com/) (optional, for development)
- [terraform-docs](https://terraform-docs.io/) (optional, for documentation generation)

## Quick Start

### 1. Clone and Configure

```bash
# Clone the repository
git clone <repository-url>
cd external-event-receiver

# Copy example configuration
cp terraform.tfvars.example terraform.tfvars

# Edit with your values
vim terraform.tfvars
```

### 2. Configure Your Accounts

Edit `terraform.tfvars`:

```hcl
resend_accounts = {
  production = "whsec_your_production_secret"
  marketing  = "whsec_your_marketing_secret"
}

email_subscribers = [
  "alerts@yourcompany.com"
]
```

### 3. Deploy

```bash
# Initialize Terraform
terraform init

# Review the plan
terraform plan

# Deploy
terraform apply
```

### 4. Configure Resend Webhooks

After deployment, Terraform outputs the webhook URLs:

```
webhook_endpoints = {
  "production" = "https://xxx.lambda-url.eu-central-1.on.aws/resend/production"
  "marketing"  = "https://xxx.lambda-url.eu-central-1.on.aws/resend/marketing"
}
```

Add these URLs to your Resend webhook settings in the [Resend Dashboard](https://resend.com/webhooks).

## Development

### Setup

```bash
# Install pre-commit hooks
pip install pre-commit
pre-commit install

# Install Lambda dependencies
cd lambda
npm install
```

### Running Tests

```bash
cd lambda
npm test
```

### Pre-commit Hooks

The project uses pre-commit hooks for:

- Terraform formatting and validation
- Terraform documentation generation
- ESLint for JavaScript
- Security scanning with Trivy

Run manually:

```bash
pre-commit run --all-files
```

## Customization

### Message Templates

Edit the templates in [lambda/index.js](lambda/index.js):

```javascript
const DEFAULT_SUBJECT = "🚨 ALERT: Event Notification";
const DEFAULT_MESSAGE_TEMPLATE = `
External Event Received

Event Details:
{eventData}
`;
```

### Adding New Webhook Providers

The architecture supports adding new webhook providers. Create a new handler following the pattern in `handleResendWebhook()` and add routing in the main handler.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
|------|---------|
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.14.0 |
| <a name="requirement_archive"></a> [archive](#requirement\_archive) | ~> 2 |
| <a name="requirement_aws"></a> [aws](#requirement\_aws) | ~> 6 |

## Providers

| Name | Version |
|------|---------|
| <a name="provider_archive"></a> [archive](#provider\_archive) | ~> 2 |
| <a name="provider_aws"></a> [aws](#provider\_aws) | ~> 6 |

## Modules

No modules.

## Resources

| Name | Type |
|------|------|
| [aws_cloudwatch_log_group.lambda_logs](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/cloudwatch_log_group) | resource |
| [aws_iam_role.lambda_execution](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role_policy.lambda_logging](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy) | resource |
| [aws_iam_role_policy.lambda_sns](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy) | resource |
| [aws_lambda_function.webhook_handler](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/lambda_function) | resource |
| [aws_lambda_function_url.webhook](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/lambda_function_url) | resource |
| [aws_sns_topic.event_notifications](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/sns_topic) | resource |
| [aws_sns_topic_policy.event_notifications](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/sns_topic_policy) | resource |
| [aws_sns_topic_subscription.email_subscriptions](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/sns_topic_subscription) | resource |
| [archive_file.lambda_zip](https://registry.terraform.io/providers/hashicorp/archive/latest/docs/data-sources/file) | data source |
| [aws_caller_identity.current](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/caller_identity) | data source |
| [aws_region.current](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/region) | data source |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_aws_region"></a> [aws\_region](#input\_aws\_region) | AWS region to deploy resources | `string` | `"eu-central-1"` | no |
| <a name="input_cors_allowed_origins"></a> [cors\_allowed\_origins](#input\_cors\_allowed\_origins) | List of allowed origins for CORS. Use ['*'] to allow all origins. | `list(string)` | <pre>[<br/>  "*"<br/>]</pre> | no |
| <a name="input_default_tags"></a> [default\_tags](#input\_default\_tags) | Default tags to apply to all resources | `map(string)` | <pre>{<br/>  "Environment": "production",<br/>  "ManagedBy": "terraform",<br/>  "Project": "external-event-receiver"<br/>}</pre> | no |
| <a name="input_email_subscribers"></a> [email\_subscribers](#input\_email\_subscribers) | List of email addresses to subscribe to the SNS topic | `list(string)` | `[]` | no |
| <a name="input_project_name"></a> [project\_name](#input\_project\_name) | Name prefix for all resources | `string` | `"external-event-receiver"` | no |
| <a name="input_resend_accounts"></a> [resend\_accounts](#input\_resend\_accounts) | Map of Resend account names to their webhook secrets. Each account will be accessible at /resend/{accountName} | `map(string)` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_aws_region"></a> [aws\_region](#output\_aws\_region) | AWS region where resources are deployed |
| <a name="output_cloudwatch_log_group_lambda"></a> [cloudwatch\_log\_group\_lambda](#output\_cloudwatch\_log\_group\_lambda) | The CloudWatch log group for Lambda function |
| <a name="output_lambda_function_arn"></a> [lambda\_function\_arn](#output\_lambda\_function\_arn) | The ARN of the Lambda function |
| <a name="output_lambda_function_name"></a> [lambda\_function\_name](#output\_lambda\_function\_name) | The name of the Lambda function |
| <a name="output_sns_topic_arn"></a> [sns\_topic\_arn](#output\_sns\_topic\_arn) | The ARN of the SNS topic |
| <a name="output_sns_topic_name"></a> [sns\_topic\_name](#output\_sns\_topic\_name) | The name of the SNS topic |
| <a name="output_webhook_base_url"></a> [webhook\_base\_url](#output\_webhook\_base\_url) | The base URL endpoint for the webhook (Lambda Function URL) |
| <a name="output_webhook_endpoints"></a> [webhook\_endpoints](#output\_webhook\_endpoints) | The full webhook URLs for each configured Resend account |
<!-- END_TF_DOCS -->

## Security Considerations

- Webhook secrets are stored as Lambda environment variables (encrypted at rest)
- All webhook requests are validated before processing
- SNS topic is private (no public access)
- CloudWatch logs are retained for 14 days
- Lambda function runs with minimal IAM permissions

## Troubleshooting

### Webhook Verification Failed

- Verify the webhook secret matches the one in Resend dashboard
- Check CloudWatch logs for detailed error messages
- Ensure the account name in the URL matches a configured account

### Email Not Received

- Confirm email subscription in SNS (check for confirmation email)
- Check SNS delivery status in CloudWatch
- Verify email addresses are valid

### Lambda Cold Start

The first request after deployment may take 1-2 seconds due to cold start. Subsequent requests are faster.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request
