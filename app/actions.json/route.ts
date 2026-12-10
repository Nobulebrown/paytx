import { ACTIONS_CORS_HEADERS, type ActionsJson } from "@solana/actions";

export async function GET() {
  const payload: ActionsJson = {
    rules: [
      {
        pathPattern: "/pay",
        apiPath: "/api/actions/pay",
      },
      {
        pathPattern: "/pay/**",
        apiPath: "/api/actions/pay/**",
      },
    ],
  };

  return Response.json(payload, {
    headers: ACTIONS_CORS_HEADERS,
  });
}

export const OPTIONS = GET;