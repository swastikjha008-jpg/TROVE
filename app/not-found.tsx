import Link from "next/link";

export default function NotFound() {
  return <div className="shell page empty"><h1>This artwork or page could not be found.</h1><Link className="button primary" href="/explore">Explore marketplace</Link></div>;
}
