/**
 * Lambda function to handle external webhook events.
 *
 * This function validates webhook signatures and publishes to SNS if valid.
 * Supports multiple Resend accounts with path-based routing:
 * - /resend/{accountName}: Resend webhook verification using Svix
 *
 * Environment variables:
 * - RESEND_ACCOUNTS: JSON object mapping account names to webhook secrets
 *   Example: {"production":"whsec_xxx","marketing":"whsec_yyy"}
 * - SNS_TOPIC_ARN: ARN of the SNS topic to publish to
 */

import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { Webhook } from "svix";

// Initialize SNS client
const snsClient = new SNSClient({});

// Environment variables
const RESEND_ACCOUNTS_JSON = process.env.RESEND_ACCOUNTS;
const SNS_TOPIC_ARN = process.env.SNS_TOPIC_ARN;

// Validate required environment variables at startup
if (!RESEND_ACCOUNTS_JSON) {
  throw new Error("RESEND_ACCOUNTS environment variable is required");
}
if (!SNS_TOPIC_ARN) {
  throw new Error("SNS_TOPIC_ARN environment variable is required");
}

// Parse and validate Resend accounts configuration
let RESEND_ACCOUNTS;
try {
  RESEND_ACCOUNTS = JSON.parse(RESEND_ACCOUNTS_JSON);
} catch (error) {
  throw new Error(`RESEND_ACCOUNTS must be valid JSON: ${error.message}`);
}

if (
  typeof RESEND_ACCOUNTS !== "object" ||
  Object.keys(RESEND_ACCOUNTS).length === 0
) {
  throw new Error(
    "RESEND_ACCOUNTS must be a non-empty object mapping account names to secrets",
  );
}

// Log configured accounts (without secrets) for debugging
console.log(
  `Configured Resend accounts: ${Object.keys(RESEND_ACCOUNTS).join(", ")}`,
);

// Customizable message templates - modify these as needed
const DEFAULT_SUBJECT = "🚨 ALERT: Event Notification";
const DEFAULT_MESSAGE_TEMPLATE = `
External Event Received

Event Details:
{eventData}

`;

/**
 * Validate Resend webhook signature using Svix.
 *
 * @param {string} payload - The raw request body
 * @param {Object} headers - The request headers
 * @param {string} webhookSecret - The webhook secret for verification
 * @returns {Object} The verified payload if valid
 * @throws {Error} If verification fails
 */
function validateResendSignature(payload, headers, webhookSecret) {
  const svixId = headers["svix-id"] || headers["Svix-Id"];
  const svixTimestamp = headers["svix-timestamp"] || headers["Svix-Timestamp"];
  const svixSignature = headers["svix-signature"] || headers["Svix-Signature"];

  if (!svixId || !svixTimestamp || !svixSignature) {
    throw new Error("Missing Svix headers for webhook verification");
  }

  const wh = new Webhook(webhookSecret);

  // Verify the webhook - throws on error, returns verified content on success
  return wh.verify(payload, {
    "svix-id": svixId,
    "svix-timestamp": svixTimestamp,
    "svix-signature": svixSignature,
  });
}

/**
 * Format the SNS message and subject.
 *
 * @param {Object} eventData - The parsed event data from the webhook
 * @param {string} source - The webhook source (e.g., 'resend')
 * @returns {Object} Object containing subject and message
 */
function formatMessage(eventData, source, accountName) {
  // Customize the subject based on event type if available
  const eventType =
    eventData.type || eventData.event_type || eventData.event || "unknown";
  let subject = `${DEFAULT_SUBJECT} [${source}/${accountName}]: ${eventType}`;

  // Truncate subject to 100 characters (SNS limit)
  if (subject.length > 100) {
    subject = subject.substring(0, 97) + "...";
  }

  // Format the message body
  const message = DEFAULT_MESSAGE_TEMPLATE.replace(
    "{eventData}",
    JSON.stringify(eventData, null, 2),
  );

  return { subject, message };
}

/**
 * Publish a message to the SNS topic.
 *
 * @param {string} subject - The email subject
 * @param {string} message - The message body
 * @returns {Promise<Object>} SNS publish response
 */
async function publishToSns(subject, message) {
  const command = new PublishCommand({
    TopicArn: SNS_TOPIC_ARN,
    Subject: subject,
    Message: message,
  });

  const response = await snsClient.send(command);
  console.log(`Message published to SNS. MessageId: ${response.MessageId}`);
  return response;
}

/**
 * Extract the path from the Lambda Function URL event.
 *
 * @param {Object} event - The Lambda event
 * @returns {string} The request path
 */
function getRequestPath(event) {
  // Lambda Function URL format
  if (event.rawPath) {
    return event.rawPath;
  }
  // API Gateway format
  if (event.requestContext?.http?.path) {
    return event.requestContext.http.path;
  }
  if (event.path) {
    return event.path;
  }
  return "/";
}

/**
 * Create an HTTP response object.
 *
 * @param {number} statusCode - HTTP status code
 * @param {Object} body - Response body
 * @returns {Object} Lambda response object
 */
function createResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  };
}

/**
 * Handle Resend webhook requests.
 *
 * @param {string} body - Raw request body
 * @param {Object} headers - Request headers
 * @param {string} accountName - The Resend account name from the path
 * @returns {Promise<Object>} Lambda response
 */
async function handleResendWebhook(body, headers, accountName) {
  // Check if account exists in configuration
  const webhookSecret = RESEND_ACCOUNTS[accountName];
  if (!webhookSecret) {
    console.error(`Unknown Resend account: ${accountName}`);
    return createResponse(404, {
      error: "Not Found",
      message: `Unknown Resend account: ${accountName}. Configured accounts: ${Object.keys(
        RESEND_ACCOUNTS,
      ).join(", ")}`,
    });
  }

  try {
    // Verify the Resend webhook signature
    const eventData = validateResendSignature(body, headers, webhookSecret);
    console.log(
      `Resend webhook signature validated successfully for account: ${accountName}`,
    );

    // Format and publish to SNS
    const { subject, message } = formatMessage(
      eventData,
      "resend",
      accountName,
    );
    const snsResponse = await publishToSns(subject, message);

    return createResponse(200, {
      message: "Resend event processed successfully",
      account: accountName,
      messageId: snsResponse.MessageId,
    });
  } catch (error) {
    console.error(
      `Resend webhook verification failed for account ${accountName}: ${error.message}`,
    );
    return createResponse(400, {
      error: "Bad Request",
      message: "Invalid Resend webhook signature",
    });
  }
}

/**
 * Lambda handler for webhook events.
 *
 * Routes requests based on path:
 * - /resend/{accountName}: Resend webhook verification using Svix
 *
 * @param {Object} event - Lambda Function URL event
 * @param {Object} _context - Lambda context (unused)
 * @returns {Promise<Object>} Lambda response
 */
export const handler = async (event, _context) => {
  console.log(`Received webhook event: ${JSON.stringify(event)}`);

  // Extract request details
  const body = event.body || "";
  const headers = event.headers || {};
  const path = getRequestPath(event);

  console.log(`Processing webhook for path: ${path}`);

  // Get the method - only POST is allowed
  const method =
    event.requestContext?.http?.method || event.httpMethod || "POST";
  if (method !== "POST") {
    return createResponse(405, {
      error: "Method Not Allowed",
      message: `Unsupported HTTP method: ${method}. Only POST is allowed.`,
    });
  }

  // Route based on path - /resend/{accountName}
  const resendMatch = path.match(/^\/resend\/([^/]+)\/?$/);
  if (resendMatch) {
    const accountName = resendMatch[1];
    return handleResendWebhook(body, headers, accountName);
  }

  // Check if it's /resend without account name
  if (path === "/resend" || path === "/resend/") {
    return createResponse(400, {
      error: "Bad Request",
      message: `Account name required. Use /resend/{accountName}. Configured accounts: ${Object.keys(
        RESEND_ACCOUNTS,
      ).join(", ")}`,
    });
  }

  // Unknown path - return 404
  return createResponse(404, {
    error: "Not Found",
    message: `Unknown webhook path: ${path}. Use /resend/{accountName}`,
  });
};
