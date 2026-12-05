import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return <Link className="brand" href="/" aria-label="Trove home">
    <Image src="/brand/trove-symbol.svg" width={36} height={36} alt="" />
    <span>TROVE</span>
  </Link>;
}

export function EthMark({ size = 16 }: { size?: number }) {
  return <Image className="eth-mark" src="/brand/ethereum.svg" width={size} height={size} alt="" />;
}

export function Network({ label = "Ethereum Sepolia" }: { label?: string }) {
  return <span className="network"><span className="network-mark"><EthMark size={18} /></span>{label}</span>;
}

export function Price({ value }: { value: number }) {
  return <span className="price"><EthMark size={15} />{new Intl.NumberFormat("en", { maximumFractionDigits: 4 }).format(value)} ETH</span>;
}
