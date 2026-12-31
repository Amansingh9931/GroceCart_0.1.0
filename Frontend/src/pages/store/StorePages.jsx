import { useEffect, useState } from "react";
import api from "../../Api/axios.js";

export function StoreManagerDashboard() {
  const [data, setData] = useState(null);
  useEffect(() => {
    api.get("/api/store/dashboard").then(({ data: result }) => setData(result));
  }, []);
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <h1 className="text-2xl font-bold text-slate-900">Dark Store Manager</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Live orders</h2><p className="mt-2 text-3xl">{data?.orders?.length || 0}</p></section>
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Low stock</h2><p className="mt-2 text-3xl">{data?.lowStock?.length || 0}</p></section>
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Expiring in 7 days</h2><p className="mt-2 text-3xl">{data?.expiring?.length || 0}</p></section>
      </div>
    </main>
  );
}

export function PickerScreen() {
  const [active, setActive] = useState(false);
  const toggleShift = async () => {
    const next = !active;
    await api.post("/api/store/shift", { active: next });
    setActive(next);
  };
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <h1 className="text-2xl font-bold">Picker Screen</h1>
      <button onClick={toggleShift} className="mt-4 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white">
        {active ? "End shift" : "Start shift"}
      </button>
    </main>
  );
}
