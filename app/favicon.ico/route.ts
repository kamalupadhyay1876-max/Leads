/** Keep browsers and crawlers that hard-code /favicon.ico away from a 404. */
export function GET(request: Request) {
  return Response.redirect(new URL('/favicon.svg', request.url), 308)
}
