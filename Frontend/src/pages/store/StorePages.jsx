import { useEffect, useState } from "react";
import api from "../../Api/axios.js";

export function StoreManagerDashboard() {
  const [data, setData] = useState(null);
  const [selectedPicker, setSelectedPicker] = useState({});
  const [stock, setStock] = useState({ productId: "", quantity: "" });

  const load = async () => {
    const { data: result } = await api.get("/api/store/dashboard");
    setData(result);
  };

  useEffect(() => {
    api.get("/api/store/dashboard").then(({ data: result }) => setData(result));
  }, []);

  const assign = async (orderId) => {
    await api.post(`/api/store/orders/${orderId}/assign`, {
      pickerId: selectedPicker[orderId] || undefined,
    });
    await load();
  };

  const receiveStock = async (event) => {
    event.preventDefault();
    await api.post("/api/store/stock/receive", stock);
    setStock({ productId: "", quantity: "" });
    await load();
  };

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <h1 className="text-2xl font-bold text-slate-900">Dark Store Manager</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Live orders</h2><p className="mt-2 text-3xl">{data?.orders?.length || 0}</p></section>
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Low stock</h2><p className="mt-2 text-3xl">{data?.lowStock?.length || 0}</p></section>
        <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">Expiring in 7 days</h2><p className="mt-2 text-3xl">{data?.expiring?.length || 0}</p></section>
      </div>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">Receive stock</h2>
        <form onSubmit={receiveStock} className="mt-3 flex flex-wrap gap-3">
          <input required value={stock.productId} onChange={(event) => setStock({ ...stock, productId: event.target.value })} placeholder="Product ID" className="rounded-lg border px-3 py-2" />
          <input required type="number" min="1" value={stock.quantity} onChange={(event) => setStock({ ...stock, quantity: event.target.value })} placeholder="Quantity" className="rounded-lg border px-3 py-2" />
          <button className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white">Receive</button>
        </form>
      </section>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">Confirmed orders</h2>
        <div className="mt-3 space-y-3">
          {data?.orders?.filter((order) => order.status === "Confirmed").map((order) => (
            <div key={order._id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
              <span className="font-semibold">{order._id}</span>
              <select value={selectedPicker[order._id] || ""} onChange={(event) => setSelectedPicker({ ...selectedPicker, [order._id]: event.target.value })} className="rounded-lg border px-3 py-2">
                <option value="">Least busy picker</option>
                {data.pickers?.map((picker) => <option key={picker._id} value={picker._id}>{picker.name}</option>)}
              </select>
              <button onClick={() => assign(order._id)} className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white">Assign</button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export function PickerScreen() {
  const [active, setActive] = useState(false);
  const [tasks, setTasks] = useState([]);

  const loadTasks = async () => {
    const { data } = await api.get("/api/store/dashboard");
    setTasks(data.tasks || []);
  };

  useEffect(() => {
    api.get("/api/store/dashboard").then(({ data }) => setTasks(data.tasks || []));
  }, []);

  const toggleShift = async () => {
    const next = !active;
    await api.post("/api/store/shift", { active: next });
    setActive(next);
  };

  const pack = async (orderId) => {
    await api.post(`/api/store/orders/${orderId}/pack`);
    await loadTasks();
  };

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <h1 className="text-2xl font-bold">Picker Screen</h1>
      <button onClick={toggleShift} className="mt-4 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white">
        {active ? "End shift" : "Start shift"}
      </button>
      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">My assigned tasks</h2>
        <div className="mt-3 space-y-3">
          {tasks.map((order) => (
            <div key={order._id} className="flex items-center justify-between rounded-xl border p-3">
              <span>{order._id} — {order.status}</span>
              {order.status === "Picking" && <button onClick={() => pack(order._id)} className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white">Pack</button>}
            </div>
          ))}
          {!tasks.length && <p className="text-sm text-slate-500">No assigned tasks.</p>}
        </div>
      </section>
    </main>
  );
}
