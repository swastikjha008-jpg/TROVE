"use client";

import Image from "next/image";
import Link from "next/link";
import { ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Network, Price } from "@/components/brand/marks";
import { mintNFT, useDemo } from "@/components/state/demo";
import { Dialog } from "@/components/ui/dialog";
import { categories, collections, demoAddress, type NFT } from "@/lib/data/market";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a name with at least two characters.").max(70),
  description: z.string().trim().min(8, "Describe your artwork in at least eight characters.").max(650),
  category: z.string().pipe(z.enum(categories)),
  collection: z.string(),
  price: z.string().refine((value) => value === "" || (/^\d+(\.\d{1,4})?$/.test(value) && Number(value) >= .01 && Number(value) <= 4.5), "Use a price from 0.01 to 4.5 ETH, with up to 4 decimals."),
});
const validTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export function CreateNFT() {
  const { preferences, notify } = useDemo();
  const { register, control, handleSubmit, formState: { errors } } = useForm<z.input<typeof schema>, undefined, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", description: "", category: "", collection: "independent", price: "" },
  });
  const [name, category, price] = useWatch({ control, name: ["name", "category", "price"] });
  const [traits, setTraits] = useState<{ type: string; value: string }[]>([]);
  const [art, setArt] = useState("");
  const [filename, setFilename] = useState("");
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<NFT | null>(null);
  const [minted, setMinted] = useState<NFT | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readId = useRef(0);

  function upload(file?: File) {
    if (!file) return;
    const id = ++readId.current;
    setLoading(false);
    setFileError("");
    if (!validTypes.includes(file.type) || file.size > 1_500_000 || !file.size) {
      setFileError("Choose a PNG, JPG, GIF, or WebP image up to 1.5 MB.");
      return;
    }
    setLoading(true);
    const reader = new FileReader();
    const showReadError = () => {
      if (id !== readId.current) return;
      setLoading(false);
      setFileError("The selected file could not be read.");
    };
    reader.onerror = showReadError;
    reader.onload = () => {
      const source = String(reader.result);
      const image = new window.Image();
      image.onload = () => {
        if (id !== readId.current) return;
        setLoading(false);
        setArt(source);
        setFilename(file.name);
      };
      image.onerror = showReadError;
      image.src = source;
    };
    reader.readAsDataURL(file);
  }

  function preview(data: z.output<typeof schema>) {
    if (!art) { setFileError("Add an artwork image before previewing."); fileRef.current?.focus(); return; }
    if (traits.some(({ type, value }) => !type.trim() || !value.trim())) { setFormError("Complete or remove each property."); return; }
    setFormError("");
    setPending({
      ...data, price: Number(data.price), listed: !!data.price, id: "local-" + crypto.randomUUID(),
      art, alt: data.name + ", original artwork uploaded for a demo mint", creator: { name: preferences.profile.name, address: demoAddress },
      owner: demoAddress, added: Date.now(), traits: traits.map(({ type, value }) => ({ type: type.trim(), value: value.trim(), rarity: 100 })), custom: true,
    });
  }

  function confirm() {
    if (!pending) return;
    const saved = mintNFT(pending);
    setMinted(pending);
    setPending(null);
    notify(saved ? "Demo artwork minted and added to your profile." : "Browser storage is full. Your demo mint is available until this page is reloaded.");
  }

  return <div className="create-grid">
    <form className="form-stack" onSubmit={(event) => void handleSubmit(preview)(event)}>
      <div className="upload-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); upload(event.dataTransfer.files[0]); }}>
        <Upload size={23}/><label htmlFor="artwork">Upload artwork</label><p>Drag and drop, or choose a PNG, JPG, GIF, or WebP up to 1.5 MB.</p>
        <input ref={fileRef} id="artwork" type="file" accept={validTypes.join(",")} onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }}/>
        {loading && <p role="status">Reading artwork…</p>}{filename && <p className="positive">{filename}</p>}
      </div>
      {fileError && <p className="negative" role="alert">{fileError}</p>}
      <label>NFT name<input required minLength={2} maxLength={70} {...register("name")} placeholder="Name your artwork"/></label>
      <label>Description<textarea required minLength={8} maxLength={650} rows={4} {...register("description")} placeholder="Tell collectors about this piece"/></label>
      <div className="field-row">
        <label>Collection<select {...register("collection")}><option value="independent">Independent</option>{collections.map((collection) => <option key={collection.slug} value={collection.slug}>{collection.name}</option>)}</select></label>
        <label>Category<select required {...register("category")}><option value="">Choose category</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      </div>
      <fieldset className="form-stack"><legend>Properties</legend>
        {traits.map((trait, index) => <div className="trait-row" key={index}>
          <input aria-label={"Property name " + (index + 1)} placeholder="Name" maxLength={50} value={trait.type} onChange={(event) => setTraits((current) => current.map((item, pos) => pos === index ? { ...item, type: event.target.value } : item))}/>
          <input aria-label={"Property value " + (index + 1)} placeholder="Value" maxLength={60} value={trait.value} onChange={(event) => setTraits((current) => current.map((item, pos) => pos === index ? { ...item, value: event.target.value } : item))}/>
          <button className="icon-button" type="button" aria-label={"Remove property " + (index + 1)} onClick={() => setTraits((current) => current.filter((_, pos) => pos !== index))}><Trash2 size={17}/></button>
        </div>)}
        <button className="button ghost" type="button" onClick={() => setTraits([...traits, { type: "", value: "" }])}><Plus size={16}/> Add property</button>
      </fieldset>
      <div className="field-row"><label>Network<select><option>Ethereum Sepolia · Demo</option></select></label><label>Token standard<input readOnly value="ERC-721"/></label></div>
      <label>Listing price in ETH (optional)<input type="number" min=".01" max="4.5" step=".0001" {...register("price")} placeholder="0.00"/></label>
      {Object.entries(errors).map(([field, error]) => <p className="negative" role="alert" key={field}>{error.message}</p>)}
      {formError && <p className="negative" role="alert">{formError}</p>}
      <button className="button primary" disabled={loading}>Preview demo mint</button>
    </form>
    <aside className="create-preview" aria-label="Live NFT preview">
      <h2>Live preview</h2><div className="artwork draft-art">{art ? <Image src={art} alt={name || "Artwork preview"} fill unoptimized sizes="(max-width: 800px) 100vw, 40vw"/> : <div className="draft-placeholder"><ImagePlus size={36}/><span>Your artwork goes here</span></div>}</div>
      <div className="draft-copy"><div><p className="muted">{category || "Category"}</p><h3>{name || "Untitled artwork"}</h3></div>{Number(price) > 0 && <Price value={Number(price)}/>}</div>
    </aside>
    {pending && <Dialog title="Review your demo mint" onClose={() => setPending(null)}>
      <div className="artwork review-art"><Image src={pending.art} alt={pending.alt} fill unoptimized sizes="300px"/></div>
      <h3>{pending.name}</h3><p>{pending.description}</p><Network label="Ethereum Sepolia · Demo"/>
      <p className="muted">Your artwork stays in this browser. No blockchain transaction will be executed.</p><button type="button" className="button primary" onClick={confirm}>Confirm demo mint</button>
    </Dialog>}
    {minted && <Dialog title="Demo mint complete" onClose={() => setMinted(null)}><p>{minted.name} is now in your demo collection.</p><div className="actions"><Link className="button primary" href={"/nft/" + minted.id}>View artwork</Link><Link className="button ghost" href="/profile">View profile</Link></div></Dialog>}
  </div>;
}
