# =============================================================================
# Variables for External Event Receiver
# =============================================================================

variable "aws_region" {
  description = "AWS region to deploy resources"
  type        = string
  default     = "eu-central-1"
}

variable "project_name" {
  description = "Name prefix for all resources"
  type        = string
  default     = "external-event-receiver"
}

variable "resend_accounts" {
  description = "Map of Resend account names to their webhook secrets. Each account will be accessible at /resend/{accountName}"
  type        = map(string)
  sensitive   = true

  validation {
    condition     = length(var.resend_accounts) > 0
    error_message = "At least one Resend account must be configured."
  }
}

variable "email_subscribers" {
  description = "List of email addresses to subscribe to the SNS topic"
  type        = list(string)
  default     = []

  validation {
    condition = alltrue([
      for email in var.email_subscribers : can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", email))
    ])
    error_message = "All email addresses must be valid email format."
  }
}

variable "cors_allowed_origins" {
  description = "List of allowed origins for CORS. Use ['*'] to allow all origins."
  type        = list(string)
  default     = ["*"]
}

variable "default_tags" {
  description = "Default tags to apply to all resources"
  type        = map(string)
  default = {
    Project     = "external-event-receiver"
    ManagedBy   = "terraform"
    Environment = "production"
  }
}
