import Dashboard from "@/components/Dashboard";
import { HubProvider } from "@/lib/store";

export default function Home() {
  return (
    <HubProvider>
      <Dashboard />
    </HubProvider>
  );
}
