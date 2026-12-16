const url = "http://localhost:5000/api/auth/register";

async function test() {
  for (let i = 1; i <= 6; i++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });

    console.log(
      `Attempt ${i}: HTTP ${response.status}`,
      "| Policy:", response.headers.get("ratelimit-policy")
    );

    await response.text();
  }
}

test().catch(console.error);
