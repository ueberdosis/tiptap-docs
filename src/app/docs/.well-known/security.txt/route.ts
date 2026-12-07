/** security.txt (RFC 9116). `Expires` is one year after the response is made. */
export function GET() {
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);

  const securityTxt = `Contact: mailto:security@tiptap.dev
Expires: ${expires.toISOString()}
Preferred-Languages: en
Canonical: https://tiptap.dev/.well-known/security.txt
Policy: https://github.com/ueberdosis/tiptap/blob/main/SECURITY.md
`;

  return new Response(securityTxt, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
