import { ActivityFeed } from "@/components/marketplace/activity";
import { PageHeader } from "@/components/layout/page-header";
export const metadata = { title: "Activity", description: "Browse demonstration marketplace sales, listings, mints and transfers." };

export default function ActivityPage() {
  return <div className="shell page"><PageHeader label="Demo activity" title="The marketplace in motion." description="Follow simulated sales, listings, mints, and transfers across TROVE."/><ActivityFeed/></div>;
}
