import { CreateNFT } from "@/components/forms/create";
import { PageHeader } from "@/components/layout/page-header";
export const metadata = { title: "Create", description: "Preview and simulate minting your original artwork on TROVE." };

export default function CreatePage() {
  return <div className="shell page"><PageHeader label="Creator studio" title="Bring your art on-chain." description="Preview an ERC-721 collectible and simulate minting on Ethereum Sepolia."/><CreateNFT/></div>;
}
