const url = "http://localhost:5000/api/auth/login";

async function test() {
  for (let i = 1; i <= 11; i++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "test2",
        password: "3692580147"
      })
    });

    console.log(
      `Attempt ${i}: HTTP ${response.status}`,
      "| RateLimit:", response.headers.get("ratelimit"),
      "| Policy:", response.headers.get("ratelimit-policy")
    );

    await response.text();
  }
}

test().catch(console.error);
