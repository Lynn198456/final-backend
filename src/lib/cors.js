const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://localhost:5174",
]);

export function getCorsHeaders(origin) {
  const allowOrigin = allowedOrigins.has(origin) ? origin : "http://localhost:5173";

  return {
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PATCH, PUT, DELETE",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

const corsHeaders = getCorsHeaders("http://localhost:5173");

export default corsHeaders;
