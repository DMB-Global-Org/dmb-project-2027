import { ApiError, toApiErrorCode } from "./errors";

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

/**
 * Shared by the browser and the server client: posts one operation and turns a
 * GraphQL error into an `ApiError` carrying the machine-readable code.
 */
export async function postGraphQL<T>(
  url: string,
  query: string,
  variables: Record<string, unknown> | undefined,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      method: "POST",
      headers: { "content-type": "application/json", ...init.headers },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    // In the browser the request never left the device or never got an answer:
    // no connection. On the server, the backend could not be reached.
    throw new ApiError(typeof window === "undefined" ? "SERVER_ERROR" : "NETWORK");
  }

  let body: GraphQLResponse<T>;
  try {
    body = (await response.json()) as GraphQLResponse<T>;
  } catch {
    // Not JSON: a proxy or the server failed (502, 500, ...).
    throw new ApiError(response.status >= 500 ? "SERVER_ERROR" : "UNKNOWN");
  }

  const error = body.errors?.[0];
  if (error) {
    const { code, ...details } = error.extensions ?? {};
    throw new ApiError(toApiErrorCode(code), details);
  }
  if (body.data == null) throw new ApiError("UNKNOWN");
  return body.data;
}
