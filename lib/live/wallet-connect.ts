import type { EIP1193Provider } from "viem";
import { sepolia } from "viem/chains";
import type { BrowserWallet } from "./wallets";

export const walletConnectId = "walletconnect";
export const walletConnectEnabled = !!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

async function initialize() {
  const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
  if (!projectId) throw new Error("WalletConnect is unavailable on this deployment.");
  const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
  const provider = await EthereumProvider.init({
    projectId,
    optionalChains: [sepolia.id],
    showQrModal: true,
    methods: ["eth_sendTransaction", "personal_sign"],
    events: ["accountsChanged", "chainChanged"],
    metadata: {
      name: "TROVE",
      description: "TROVE marketplace on Ethereum Sepolia",
      url: window.location.origin,
      icons: [new URL("/icon.svg", window.location.origin).href],
    },
  });
  const wallet: BrowserWallet = {
    id: walletConnectId, identity: walletConnectId, name: "WalletConnect", phantom: false,
    provider: provider as unknown as EIP1193Provider,
    disconnect: async () => { if (provider.session) await provider.disconnect(); },
  };
  return { provider, wallet };
}

let connection: ReturnType<typeof initialize> | undefined;

export async function getWalletConnect(interactive: boolean) {
  connection ??= initialize().catch((error: unknown) => { connection = undefined; throw error; });
  const { provider, wallet } = await connection;
  if (!provider.session && interactive) await provider.connect();
  return provider.session ? wallet : null;
}
