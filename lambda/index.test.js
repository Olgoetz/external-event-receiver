/**
 * Unit tests for the webhook handler Lambda function.
 */

import { jest } from "@jest/globals";

// Mock environment variables
process.env.RESEND_WEBHOOK_SECRET = "whsec_test_secret_key_for_testing";
process.env.SNS_TOPIC_ARN = "arn:aws:sns:eu-central-1:123456789012:test-topic";

// Mock SNS client
const mockSend = jest.fn();
jest.unstable_mockModule("@aws-sdk/client-sns", () => ({
  SNSClient: jest.fn(() => ({
    send: mockSend,
  })),
  PublishCommand: jest.fn((params) => params),
}));

// Mock svix
const mockVerify = jest.fn();
jest.unstable_mockModule("svix", () => ({
  Webhook: jest.fn(() => ({
    verify: mockVerify,
  })),
}));

// Import handler after mocks are set up
const { handler } = await import("./index.js");

describe("Webhook Handler", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue({ MessageId: "test-message-id" });
  });

  describe("Resend Webhook (/resend)", () => {
    test("should process valid Resend webhook", async () => {
      const body = JSON.stringify({ type: "email.sent", data: { id: "123" } });
      const parsedBody = { type: "email.sent", data: { id: "123" } };

      mockVerify.mockReturnValue(parsedBody);

      const event = {
        rawPath: "/resend",
        body,
        headers: {
          "svix-id": "msg_test123",
          "svix-timestamp": "1614265330",
          "svix-signature": "v1,test_signature",
        },
        requestContext: {
          time: "2026-01-11T10:00:00Z",
        },
      };

      const response = await handler(event, {});

      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.message).toBe("Resend event processed successfully");
      expect(mockVerify).toHaveBeenCalled();
      expect(mockSend).toHaveBeenCalled();
    });

    test("should reject invalid Resend webhook signature", async () => {
      const body = JSON.stringify({ type: "email.sent" });

      mockVerify.mockImplementation(() => {
        throw new Error("Invalid signature");
      });

      const event = {
        rawPath: "/resend",
        body,
        headers: {
          "svix-id": "msg_test123",
          "svix-timestamp": "1614265330",
          "svix-signature": "v1,invalid_signature",
        },
      };

      const response = await handler(event, {});

      expect(response.statusCode).toBe(400);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.error).toBe("Bad Request");
      expect(mockSend).not.toHaveBeenCalled();
    });

    test("should handle /resend/ subpaths", async () => {
      const body = JSON.stringify({ type: "email.bounced" });
      const parsedBody = { type: "email.bounced" };

      mockVerify.mockReturnValue(parsedBody);

      const event = {
        rawPath: "/resend/events",
        body,
        headers: {
          "svix-id": "msg_test123",
          "svix-timestamp": "1614265330",
          "svix-signature": "v1,test_signature",
        },
        requestContext: {
          time: "2026-01-11T10:00:00Z",
        },
      };

      const response = await handler(event, {});

      expect(response.statusCode).toBe(200);
    });
  });

  describe("Path Routing", () => {
    test("should route /resend to Resend handler", async () => {
      const body = JSON.stringify({ type: "email.sent" });
      mockVerify.mockReturnValue({ type: "email.sent" });

      const event = {
        rawPath: "/resend",
        body,
        headers: {
          "svix-id": "msg_test",
          "svix-timestamp": "1614265330",
          "svix-signature": "v1,sig",
        },
        requestContext: { time: "2026-01-11T10:00:00Z" },
      };

      await handler(event, {});

      expect(mockVerify).toHaveBeenCalled();
    });

    test("should return 404 for unknown paths", async () => {
      const body = JSON.stringify({ type: "test.event" });
      const event = {
        rawPath: "/unknown",
        body,
        headers: {},
        requestContext: { time: "2026-01-11T10:00:00Z" },
      };

      const response = await handler(event, {});

      expect(response.statusCode).toBe(404);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.error).toBe("Not Found");
      expect(responseBody.message).toContain("/unknown");
    });

    test("should return 404 for root path", async () => {
      const body = JSON.stringify({ type: "test.event" });
      const event = {
        rawPath: "/",
        body,
        headers: {},
        requestContext: { time: "2026-01-11T10:00:00Z" },
      };

      const response = await handler(event, {});

      expect(response.statusCode).toBe(404);
    });
  });

  describe("Message Formatting", () => {
    test("should truncate long subjects to 100 characters", async () => {
      const longType = "a".repeat(150);
      const body = JSON.stringify({ type: longType });
      mockVerify.mockReturnValue({ type: longType });

      const event = {
        rawPath: "/resend",
        body,
        headers: {
          "svix-id": "msg_test",
          "svix-timestamp": "1614265330",
          "svix-signature": "v1,sig",
        },
        requestContext: { time: "2026-01-11T10:00:00Z" },
      };

      await handler(event, {});

      expect(mockSend).toHaveBeenCalled();
      const publishParams = mockSend.mock.calls[0][0];
      expect(publishParams.Subject.length).toBeLessThanOrEqual(100);
      expect(publishParams.Subject.endsWith("...")).toBe(true);
    });
  });
});
