"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Price } from "@/components/brand/marks";
import { useDemo } from "@/components/state/demo";
import { activity, artistAddress, demoAddress, eventTypes, nfts, shortAddress, type EventType, type MarketplaceActivity } from "@/lib/data/market";

export function ActivityFeed({ nftId, filters = true }: { nftId?: string; filters?: boolean }) {
  const [type, setType] = useState<EventType | "All">("All");
  const { preferences } = useDemo();
  const local: MarketplaceActivity[] = preferences.created.map((nft) => ({ id: "mint-" + nft.id, type: "Mint", nft, from: "—", to: demoAddress, at: 0 }));
  const purchases = nfts.filter((nft) => preferences.collected.includes(nft.id)).map((nft) => ({ id: "sale-" + nft.id, type: "Sale" as const, nft, from: artistAddress, to: demoAddress, at: 0, amount: nft.price }));
  const events = [...local, ...purchases, ...activity].filter((item) => (!nftId || item.nft.id === nftId) && (type === "All" || type === item.type));
  return <>
    {filters && <div className="pills" role="group" aria-label="Event type">{(["All", ...eventTypes] as const).map((item) => <button type="button" key={item} aria-pressed={type === item} onClick={() => setType(item)}>{item}</button>)}</div>}
    {events.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Artwork</th><th scope="col">Event</th><th scope="col">Amount</th><th scope="col">From</th><th scope="col">To</th><th scope="col">When</th></tr></thead>
      <tbody>{events.map((event) => <tr key={event.id}><td><Link href={"/nft/" + event.nft.id} className="table-item"><Image src={event.nft.art} unoptimized alt="" width={42} height={42}/>{event.nft.name}</Link></td>
        <td><span className="event-tag">{event.type}</span></td><td>{event.amount !== undefined ? <Price value={event.amount}/> : "—"}</td>
        <td className="mono" title={event.from}>{shortAddress(event.from)}</td><td className="mono" title={event.to}>{shortAddress(event.to)}</td><td>{event.at === 0 ? "Just now" : event.at < 60 ? event.at + "m ago" : Math.floor(event.at / 60) + "h ago"}</td></tr>)}</tbody>
    </table></div> : <div className="empty"><h3>No activity yet</h3><p>Demo marketplace activity will appear here.</p></div>}
  </>;
}
