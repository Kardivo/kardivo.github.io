"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { createAppServer } = require("../server");

const validPayload = {
  name: "Kavya Sharma",
  email: "hirenwordpress@gmail.com",
  topic: "App Support & Bug Report",
  message: "I need help with my account.",
};

async function withServer(options, run) {
  const server = createAppServer(options);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function jsonRequest(url, payload) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

test("valid contact messages are delivered through the injected SMTP transport", async () => {
  const sentMessages = [];
  await withServer({
    root: path.resolve(__dirname, ".."),
    mailConfig: { from: "hirenwordpress@gmail.com", to: "hirenwordpress@gmail.com" },
    transporter: {
      async sendMail(message) {
        sentMessages.push(message);
        return { accepted: ["hirenwordpress@gmail.com"], rejected: [] };
      },
    },
  }, async (baseUrl) => {
    const response = await jsonRequest(`${baseUrl}/api/contact`, validPayload);
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.match(result.message, /has been sent/);
    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].from, "hirenwordpress@gmail.com");
    assert.equal(sentMessages[0].to, "hirenwordpress@gmail.com");
    assert.deepEqual(sentMessages[0].replyTo, {
      name: "Kavya Sharma",
      address: "hirenwordpress@gmail.com",
    });
    assert.match(sentMessages[0].text, /I need help with my account\./);
  });
});

test("invalid contact details are rejected without sending email", async () => {
  let sent = false;
  await withServer({
    root: path.resolve(__dirname, ".."),
    mailConfig: { from: "hirenwordpress@gmail.com", to: "hirenwordpress@gmail.com" },
    transporter: {
      async sendMail() {
        sent = true;
      },
    },
  }, async (baseUrl) => {
    const response = await jsonRequest(`${baseUrl}/api/contact`, {
      ...validPayload,
      email: "not-an-email",
    });

    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /valid email address/);
    assert.equal(sent, false);
  });
});

test("the API does not report success when SMTP rejects the recipient", async () => {
  await withServer({
    root: path.resolve(__dirname, ".."),
    mailConfig: { from: "hirenwordpress@gmail.com", to: "hirenwordpress@gmail.com" },
    transporter: {
      async sendMail() {
        return { accepted: [], rejected: ["hirenwordpress@gmail.com"] };
      },
    },
  }, async (baseUrl) => {
    const response = await jsonRequest(`${baseUrl}/api/contact`, validPayload);
    const result = await response.json();

    assert.equal(response.status, 502);
    assert.match(result.message, /delivery failed/);
  });
});

test("the contact API reports missing SMTP configuration instead of claiming success", async () => {
  await withServer({
    root: path.resolve(__dirname, ".."),
    env: {},
  }, async (baseUrl) => {
    const response = await jsonRequest(`${baseUrl}/api/contact`, validPayload);
    const result = await response.json();

    assert.equal(response.status, 503);
    assert.match(result.message, /not configured/);
  });
});

test("private project files are not served from the public site", async () => {
  await withServer({ root: path.resolve(__dirname, ".."), env: {} }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/server.js`);
    assert.equal(response.status, 404);
  });
});

test("website pages are served directly from the project root", async () => {
  await withServer({ root: path.resolve(__dirname, ".."), env: {} }, async (baseUrl) => {
    for (const page of ["contact.html", "privacy-policy.html", "terms-and-conditions.html"]) {
      const response = await fetch(`${baseUrl}/${page}`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/html/);
    }
  });
});
