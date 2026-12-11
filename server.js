"use strict";

const http = require("node:http");
const path = require("node:path");
const { readFile } = require("node:fs/promises");
const nodemailer = require("nodemailer");

const PROJECT_ROOT = __dirname;
const MAX_BODY_BYTES = 24 * 1024;
const CONTACT_TOPICS = new Set([
  "App Support & Bug Report",
  "Privacy & Data Request",
  "Google Play Feedback",
  "General Inquiry",
]);
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
};

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let byteLength = 0;
  let tooLarge = false;

  for await (const chunk of request) {
    byteLength += chunk.length;
    if (byteLength > MAX_BODY_BYTES) {
      tooLarge = true;
      continue;
    }
    chunks.push(chunk);
  }

  if (tooLarge) {
    throw createHttpError(413, "The submitted message is too large.");
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw createHttpError(400, "The request must contain valid JSON.");
  }

  return payload;
}

function validateContactPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { error: "Please submit a valid contact form." };
  }

  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const topic = typeof payload.topic === "string" ? payload.topic.trim() : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";

  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) {
    return { error: "Enter a name of 1 to 100 characters." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (!CONTACT_TOPICS.has(topic)) {
    return { error: "Choose a valid contact topic." };
  }
  if (!message || message.length > 5000) {
    return { error: "Enter a message of 1 to 5000 characters." };
  }

  return { value: { name, email, topic, message } };
}

function loadSmtpConfig(env) {
  const missing = ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"].filter(
    (key) => !env[key] || !env[key].trim(),
  );
  if (missing.length) {
    return { error: `Missing SMTP settings: ${missing.join(", ")}.` };
  }

  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: "SMTP_PORT must be a valid TCP port." };
  }

  const secureValue = (env.SMTP_SECURE || "").trim().toLowerCase();
  if (secureValue && secureValue !== "true" && secureValue !== "false") {
    return { error: "SMTP_SECURE must be true or false." };
  }
  const secure = secureValue ? secureValue === "true" : port === 465;

  const from = (env.SMTP_FROM || env.SMTP_USER).trim();
  const to = (env.CONTACT_TO || "hirenwordpress@gmail.com").trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(from) || !emailPattern.test(to)) {
    return { error: "SMTP_FROM and CONTACT_TO must be valid email addresses." };
  }

  return {
    value: {
      from,
      to,
      transport: {
        host: env.SMTP_HOST.trim(),
        port,
        secure,
        requireTLS: !secure,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: env.SMTP_USER.trim(),
          pass: env.SMTP_PASSWORD,
        },
      },
    },
  };
}

function isPublicPath(root, filePath) {
  const relativePath = path.relative(root, filePath);
  if ([
    "index.html",
    "contact.html",
    "privacy-policy.html",
    "terms-and-conditions.html",
  ].includes(relativePath)) {
    return true;
  }

  const firstSegment = relativePath.split(path.sep)[0];
  return ["assets", "css", "js"].includes(firstSegment)
    && relativePath !== firstSegment;
}

async function serveStaticFile(request, response, root, pathname) {
  const relativePath = pathname === "/"
    ? "index.html"
    : pathname.replace(/^[/\\]+/, "");
  const filePath = path.resolve(root, relativePath);

  if (
    (filePath !== root && !filePath.startsWith(`${root}${path.sep}`))
    || !isPublicPath(root, filePath)
  ) {
    sendJson(response, 404, { message: "Page not found." });
    return;
  }

  let content;
  try {
    content = await readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      sendJson(response, 404, { message: "Page not found." });
      return;
    }
    throw error;
  }

  const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()];
  if (!contentType) {
    sendJson(response, 404, { message: "Page not found." });
    return;
  }

  response.writeHead(200, {
    "Cache-Control": "no-cache",
    "Content-Length": content.length,
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
  });
  response.end(request.method === "HEAD" ? undefined : content);
}

function createAppServer({
  root = PROJECT_ROOT,
  env = process.env,
  transporter: injectedTransporter,
  mailConfig: injectedMailConfig,
} = {}) {
  const smtp = injectedMailConfig
    ? { value: injectedMailConfig }
    : loadSmtpConfig(env);
  const mailConfig = smtp.value;
  const transporter = injectedTransporter
    || (mailConfig ? nodemailer.createTransport(mailConfig.transport) : null);

  const server = http.createServer(async (request, response) => {
    try {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      } catch {
        sendJson(response, 400, { message: "The request URL is invalid." });
        return;
      }

      if (pathname === "/api/contact") {
        if (request.method !== "POST") {
          response.setHeader("Allow", "POST");
          sendJson(response, 405, { message: "Use POST to submit the contact form." });
          return;
        }

        if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")) {
          sendJson(response, 415, { message: "The contact form must be submitted as JSON." });
          return;
        }

        let payload;
        try {
          payload = await readJsonBody(request);
        } catch (error) {
          sendJson(response, error.statusCode || 400, { message: error.message });
          return;
        }

        const validated = validateContactPayload(payload);
        if (validated.error) {
          sendJson(response, 400, { message: validated.error });
          return;
        }

        if (!mailConfig || !transporter) {
          sendJson(response, 503, {
            message: "Email delivery is not configured yet.",
          });
          return;
        }

        const { name, email, topic, message } = validated.value;
        try {
          const delivery = await transporter.sendMail({
            from: mailConfig.from,
            to: mailConfig.to,
            replyTo: { name, address: email },
            subject: `Kardivo contact: ${topic}`,
            text: [`Name: ${name}`, `Email: ${email}`, `Topic: ${topic}`, "", message].join("\n"),
          });
          const accepted = Array.isArray(delivery.accepted)
            ? delivery.accepted.map((recipient) => String(recipient).toLowerCase())
            : [];
          if (!accepted.includes(mailConfig.to.toLowerCase())) {
            throw new Error("SMTP did not accept the configured recipient.");
          }
        } catch (error) {
          console.error("SMTP delivery failed:", error.message);
          sendJson(response, 502, {
            message: "Email delivery failed. Please try again.",
          });
          return;
        }

        sendJson(response, 200, {
          message: "Your message has been sent. We will reply within one to two business days.",
        });
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        response.setHeader("Allow", "GET, HEAD");
        sendJson(response, 405, { message: "Method not allowed." });
        return;
      }

      await serveStaticFile(request, response, root, pathname);
    } catch (error) {
      console.error("Request handling failed:", error.message);
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      sendJson(response, 500, { message: "The server could not process this request." });
    }
  });
  server.emailReady = Boolean(mailConfig && transporter);
  server.transporter = transporter;
  return server;
}

function startServer() {
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
  }

  const server = createAppServer();
  const host = process.env.HOST || "0.0.0.0";
  if (!server.emailReady) {
    console.warn("SMTP is not configured; contact form submissions will not be sent.");
  } else {
    server.transporter.verify()
      .then(() => console.log("SMTP connection verified."))
      .catch((error) => console.error("SMTP connection verification failed:", error.message));
  }

  server.listen(port, host, () => {
    console.log(`Kardivo website listening on http://${host}:${port}`);
  });

  server.on("error", (error) => {
    console.error("Website server failed to start:", error.message);
    process.exitCode = 1;
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createAppServer,
  loadSmtpConfig,
  validateContactPayload,
};
