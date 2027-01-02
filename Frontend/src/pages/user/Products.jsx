import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Filter, ShoppingCart, SlidersHorizontal, Star } from "lucide-react";
import { ShopContext } from "../../Context/ShopContext.jsx";
import { SHOP_CATEGORIES } from "../../Config/shopCategories.js";
import api from "../../Api/axios.js";

const PAGE_SIZE = 24;
const fallbackImage = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320" viewBox="0 0 420 320"><rect width="420" height="320" rx="24" fill="#ecfdf5"/><g fill="#059669" font-family="Arial,sans-serif" text-anchor="middle"><text x="210" y="150" font-size="28" font-weight="700">GroceCart</text><text x="210" y="190" font-size="18">Product image unavailable</text></g></svg>'
);
const titleCase = (value) => value.replace(/\b\w/g, (letter) => letter.toUpperCase());

function ProductCard({ product, quantity, onAdd, onUpdate, onOpen }) {
  const discount = product.originalPrice > product.price ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100) : 0;
  return (
    <article className="group flex min-h-[390px] flex-col overflow-hidden rounded-[22px] border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg">
      <button onClick={onOpen} className="relative flex h-44 items-center justify-center overflow-hidden rounded-[18px] bg-slate-100" aria-label={`View ${product.name}`}>
        {discount > 0 && <span className="absolute left-2 top-2 z-10 rounded-full bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-600">{discount}% OFF</span>}
        <img loading="lazy" decoding="async" src={product.imageUrl?.[0] || fallbackImage} alt={product.name} onError={(event) => { event.currentTarget.src = fallbackImage; }} className="h-full w-full object-contain p-3 transition duration-300 group-hover:scale-105" />
      </button>
      <button onClick={onOpen} className="mt-4 text-left"><h2 className="line-clamp-2 min-h-11 text-[15px] font-bold leading-5 text-slate-800 group-hover:text-emerald-700">{product.name}</h2></button>
      <div className="mt-3 flex items-center gap-1 text-xs text-amber-500"><Star size={14} fill="currentColor" /><Star size={14} fill="currentColor" /><Star size={14} fill="currentColor" /><Star size={14} fill="currentColor" /><Star size={14} className="text-slate-300" /><span className="ml-1 text-slate-400">(4.2)</span></div>
      <p className="mt-2 truncate text-sm text-slate-500">{product.name.split(" - ")[0]} · {product.quantity || "1 pack"}</p>
      <div className="mt-auto flex items-end justify-between gap-2 pt-4"><div><p className="text-xl font-bold text-emerald-700">₹{product.price}</p>{discount > 0 && <p className="text-xs text-slate-400 line-through">₹{product.originalPrice}</p>}</div>{quantity > 0 ? <div className="flex items-center overflow-hidden rounded-full bg-emerald-600 text-white shadow-sm"><button onClick={() => onUpdate(quantity - 1)} className="px-3 py-2 text-lg leading-none hover:bg-emerald-700" aria-label="Decrease quantity">−</button><span className="min-w-5 text-center text-sm font-semibold">{quantity}</span><button onClick={() => onUpdate(quantity + 1)} className="px-3 py-2 text-lg leading-none hover:bg-emerald-700" aria-label="Increase quantity">+</button></div> : <button onClick={onAdd} className="grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-700 transition hover:bg-emerald-600 hover:text-white" aria-label={`Add ${product.name} to cart`}><ShoppingCart size={20} /></button>}</div>
    </article>
  );
}

export default function Products() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    productsLoading,
    productsError,
    getProductData,
    cartItems,
    addToCart,
    updateQuantity,
    setCartDrawerOpen,
    search,
    getCartCount,
    getCartAmount,
    currency,
  } = useContext(ShopContext);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("featured");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [serverProducts, setServerProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const requestSequence = useRef(0);
  const selectedCategory = searchParams.get("category") || "";
  const categoryName = SHOP_CATEGORIES.find((category) => category.value === selectedCategory)?.label || titleCase(selectedCategory || "All Products");
  // Keep every category visible even while the catalogue is loading or a
  // category currently has no matching products.
  const categories = SHOP_CATEGORIES;
  useEffect(() => {
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        const { data } = await api.get("/api/products/search", {
          params: { q: search, category: selectedCategory, sortBy, page, limit: PAGE_SIZE, minPrice, maxPrice },
          signal: controller.signal,
        });
        if (sequence !== requestSequence.current) return;
        setServerProducts(data.products || []);
        setPagination(data.pagination || { page, pages: 1, total: data.products?.length || 0 });
      } catch (error) {
        if (error.code === "ERR_CANCELED" || controller.signal.aborted) return;
        if (sequence !== requestSequence.current) return;
        setServerProducts([]);
        setSearchError("Search is unavailable. Please try again.");
      } finally {
        if (sequence === requestSequence.current) setSearchLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, selectedCategory, sortBy, page, minPrice, maxPrice]);

  const filteredProducts = serverProducts;
  const pages = pagination.pages;
  const visibleProducts = filteredProducts;

  const selectCategory = (category) => {
    setPage(1);
    setSearchParams(category.value ? { category: category.value } : {});
  };

  return (
    <main className="min-h-screen bg-slate-50 pb-12 text-slate-800">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
              <button onClick={() => navigate("/")} className="hover:text-emerald-700 font-medium">Home</button>
              {" / "}
              <button onClick={() => { setPage(1); setSearchParams({}); }} className={`hover:text-emerald-700 ${!selectedCategory ? "text-emerald-700 font-semibold" : ""}`}>Shop</button>
              {selectedCategory && (
                <>
                  {" / "}
                  <span className="text-emerald-600 font-semibold">{categoryName}</span>
                </>
              )}
            </nav>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">{categoryName}</h1>
          </div>
          <button onClick={() => setCartDrawerOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white md:hidden">
            <ShoppingCart size={17} /> Open cart
          </button>
        </div>
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-5">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Filter size={20} /> Category</h2>
            <div className="mt-4 space-y-1">{categories.map((category) => <button key={category.label} onClick={() => selectCategory(category)} className={`w-full rounded-xl px-3 py-2 text-left text-sm transition ${selectedCategory === category.value ? "bg-emerald-100 font-medium text-emerald-700" : "text-slate-600 hover:bg-slate-50"}`}>{category.label}</button>)}</div>
            <h2 className="mt-6 text-lg font-bold">Price</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input type="number" min="0" value={minPrice} onChange={(event) => { setMinPrice(event.target.value); setPage(1); }} placeholder="Min" className="min-w-0 rounded-xl border px-3 py-2 text-sm" />
              <input type="number" min="0" value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setPage(1); }} placeholder="Max" className="min-w-0 rounded-xl border px-3 py-2 text-sm" />
            </div>
          </aside>
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600">
                Showing <strong>{filteredProducts.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filteredProducts.length)}</strong> of <strong>{filteredProducts.length}</strong> products
              </p>
              <div className="flex items-center gap-2">
                <label htmlFor="sort-filter" className="text-xs font-semibold text-slate-500 hidden sm:inline">Sort by:</label>
                <select
                  id="sort-filter"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-emerald-500 cursor-pointer shadow-xs"
                >
                  <option value="featured">Featured</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                  <option value="name">Product Name (A-Z)</option>
                </select>
              </div>
            </div>
            {searchLoading || productsLoading ? <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" /></div> : searchError || productsError ? <div className="rounded-2xl bg-red-50 p-5 text-red-700"><p>{searchError || productsError}</p><button onClick={getProductData} className="mt-3 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold">Try again</button></div> : visibleProducts.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">No products found. Try a different category or search.</div> : <><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{visibleProducts.map((product) => { const size = "standard"; const quantity = cartItems?.[product._id]?.[size] || 0; return <ProductCard key={product._id} product={product} quantity={quantity} onAdd={() => addToCart(product._id, size)} onUpdate={(nextQuantity) => updateQuantity(product._id, size, nextQuantity)} onOpen={() => navigate(`/products/${product._id}`)} />; })}</div>{pages > 1 && <div className="mt-8 flex items-center justify-center gap-3"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {pages}</span><button disabled={page === pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-40">Next</button></div>}</>}
          </section>
        </div>
      </div>

      {/* Floating Mobile Cart Peek Bar */}
      {getCartCount && getCartCount() > 0 && (
        <aside
          aria-label="Cart summary"
          className="fixed bottom-4 left-4 right-4 z-40 md:hidden animate-in slide-in-from-bottom duration-300"
        >
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-emerald-700 px-5 py-3.5 text-white shadow-xl shadow-emerald-900/30 active:scale-98 transition"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-800 text-xs font-bold">
                {getCartCount()}
              </span>
              <div className="text-left leading-none">
                <span className="block text-xs font-semibold text-emerald-100">
                  {getCartCount() === 1 ? "1 Item" : `${getCartCount()} Items`}
                </span>
                <span className="mt-0.5 block text-sm font-extrabold">
                  {currency || "₹"}{getCartAmount ? getCartAmount() : ""}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold bg-white text-emerald-800 px-3.5 py-1.5 rounded-xl shadow-xs">
              <span>View Basket</span>
            </div>
          </button>
        </aside>
      )}
    </main>
  );
}
