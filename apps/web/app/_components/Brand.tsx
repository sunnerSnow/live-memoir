import Link from "next/link";

export function Brand({ href }: { href?: string }) {
  const mark = (
    <>
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <b>現場回憶錄</b>
    </>
  );
  return href ? (
    <Link className="logo" href={href} aria-label="現場回憶錄，回到票根牆">{mark}</Link>
  ) : (
    <span className="logo">{mark}</span>
  );
}
