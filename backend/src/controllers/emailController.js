// Ported from src/app/api/test-email/route.js — identical request/response
// shapes so the unchanged email-test settings page keeps working.
import { sendEmail } from "@/lib/mail";
import {
    welcomeEmailTemplate,
    taskAssignedEmailTemplate,
    taskStatusChangedEmailTemplate,
    passwordResetEmailTemplate,
    roleChangedEmailTemplate,
} from "@/lib/emailTemplates";

/**
 * Email Testing API Endpoint
 *
 * POST /api/test-email
 * Body: { type: "welcome" | "taskAssigned" | "taskStatusChanged" | "passwordReset" | "roleChanged" | "connection", email?: string }
 */
export async function testEmail(req, res) {
    try {
        const user = req.user;

        // Only admins can test emails
        if (!user || user.role !== "admin") {
            return res.status(403).json({ error: "Unauthorized. Admin access required." });
        }

        const { type, email } = req.body || {};

        // Use provided email or fall back to current user's email
        const recipientEmail = email || user.email;

        if (!recipientEmail) {
            return res.status(400).json({ error: "No recipient email provided." });
        }

        let emailResult;

        switch (type) {
            case "welcome":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    ...welcomeEmailTemplate({
                        name: "Test User",
                        email: recipientEmail,
                        tempPassword: "TestPassword123!",
                    }),
                });
                break;

            case "taskAssigned":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    ...taskAssignedEmailTemplate({
                        employeeName: user.name,
                        taskTitle: "Test Task - Complete Documentation",
                        creatorName: "Admin Manager",
                    }),
                });
                break;

            case "taskStatusChanged":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    ...taskStatusChangedEmailTemplate({
                        recipientName: user.name,
                        taskTitle: "Test Task - Complete Documentation",
                        oldStatus: "Pending",
                        newStatus: "In Progress",
                        actorName: user.name,
                    }),
                });
                break;

            case "passwordReset":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    ...passwordResetEmailTemplate({
                        name: user.name,
                        resetToken: "test-token-demo-only",
                    }),
                });
                break;

            case "roleChanged":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    ...roleChangedEmailTemplate({
                        name: user.name,
                        oldRole: "employee",
                        newRole: "admin",
                        actorName: "System Administrator",
                    }),
                });
                break;

            case "connection":
                emailResult = await sendEmail({
                    to: recipientEmail,
                    subject: "Employee TMS - Connection Test",
                    html: `
                        <div style="font-family: sans-serif; padding: 20px; background: #020617; color: #f8fafc; border-radius: 12px;">
                            <h2 style="color: #7c3aed;">✅ SMTP Connection Successful!</h2>
                            <p>Your Employee TMS email system is configured correctly.</p>
                            <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
                            <p><strong>Tested by:</strong> ${user.name} (${user.email})</p>
                        </div>
                    `,
                });
                break;

            default:
                return res.status(400).json({ error: "Invalid email type specified." });
        }

        if (emailResult) {
            return res.json({
                success: true,
                message: `Test email sent successfully to ${recipientEmail}`,
                type,
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send test email. Check server logs for details.",
            });
        }
    } catch (error) {
        console.error("Test email API error:", error);
        return res.status(500).json({ error: "An unexpected error occurred while sending test email." });
    }
}
