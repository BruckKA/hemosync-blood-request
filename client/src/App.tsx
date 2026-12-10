import { useEffect, useState } from "react";
import DeadlineTimer from "./components/DeadlineTimer";
import LabDashboardPage from "./pages/LabDashboardPage";
import WardRequestPage from "./pages/WardRequestPage";
import { fetchRequests, fetchSettings, updateSettings } from "./services/api";
import { socket } from "./services/socket";
import type { HospitalSettings, TransfusionRequest } from "./types/transfusion";

type Station = "ward" | "lab";

function getInitialStation(): Station {
  const param = new URLSearchParams(window.location.search).get("station");
  return param === "lab" ? "lab" : "ward";
}

export default function App() {
  const [station, setStation] = useState<Station>(getInitialStation);
  const [connected, setConnected] = useState<boolean>(socket.connected);
  const [requests, setRequests] = useState<TransfusionRequest[]>([]);
  const [settings, setSettings] = useState<HospitalSettings>({
    hospital_name: "Zewditu Memorial Hospital",
    daily_pickup_deadline: "14:00",
  });

  useEffect(() => {
    fetchRequests().then(setRequests).catch(console.error);
    fetchSettings().then(setSettings).catch(console.error);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onCreated = (r: TransfusionRequest) =>
      setRequests((p) => (p.some((x) => x.id === r.id) ? p : [r, ...p]));
    const onUpdated = (r: TransfusionRequest) =>
      setRequests((p) => p.map((x) => (x.id === r.id ? r : x)));
    const onDeleted = (id: string) =>
      setRequests((p) => p.filter((x) => x.id !== id));
    const onCleared = () => setRequests([]);
    const onSettings = (s: HospitalSettings) => setSettings(s);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("request:created", onCreated);
    socket.on("request:updated", onUpdated);
    socket.on("request:deleted", onDeleted);
    socket.on("requests:cleared", onCleared);
    socket.on("settings:updated", onSettings);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("request:created", onCreated);
      socket.off("request:updated", onUpdated);
      socket.off("request:deleted", onDeleted);
      socket.off("requests:cleared", onCleared);
      socket.off("settings:updated", onSettings);
    };
  }, []);

  async function handleSaveCutoff(newCutoff: string) {
    const updated = await updateSettings({ daily_pickup_deadline: newCutoff });
    setSettings(updated);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f7] text-slate-900">
      {/* DHIS2 Top Header Bar */}
      <header className="bg-[#2c6693] text-white px-5 py-2.5 border-b border-[#1d4b6e] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold text-sm tracking-wide uppercase">
            HemoSync AI — {settings.hospital_name}
          </h1>
          <p className="text-[11px] text-blue-100">
            Addis Ababa City Administration Health Bureau • Hospital LAN Blood Sync
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStation("ward")}
            className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
              station === "ward"
                ? "bg-white text-[#2c6693]"
                : "bg-[#1f4e73] text-blue-100 hover:bg-[#183e5c]"
            }`}
          >
            Zewditu Ward Station
          </button>
          <button
            type="button"
            onClick={() => setStation("lab")}
            className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
              station === "lab"
                ? "bg-white text-[#2c6693]"
                : "bg-[#1f4e73] text-blue-100 hover:bg-[#183e5c]"
            }`}
          >
            Blood Bank Lab Station ({requests.length})
          </button>

          <span
            className={`ml-2 px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
              connected
                ? "bg-emerald-700 text-white"
                : "bg-red-700 text-white"
            }`}
          >
            {connected ? "LAN Online" : "Offline"}
          </span>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 pt-3">
        <DeadlineTimer
          cutoffTime={settings.daily_pickup_deadline}
          editable={station === "lab"}
          onSaveCutoff={handleSaveCutoff}
        />
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4">
        {station === "ward" ? (
          <WardRequestPage settings={settings} requests={requests} />
        ) : (
          <LabDashboardPage requests={requests} />
        )}
      </main>
    </div>
  );
}