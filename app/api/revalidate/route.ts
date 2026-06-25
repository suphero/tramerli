import { revalidateTag } from "next/cache";

export async function POST(request: Request) {
  // Check token authentication
  const token = request.headers.get("x-revalidate-token");
  const expectedToken = process.env.REVALIDATE_TOKEN;

  if (!token || token !== expectedToken) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  // Extract year from query params
  const url = new URL(request.url);
  const year = url.searchParams.get("year");

  if (!year) {
    return new Response(JSON.stringify({ error: "Missing year parameter" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  // Revalidate the tag
  revalidateTag(`catalog-${year}`, "max");

  return new Response(JSON.stringify({ revalidated: true, year }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
