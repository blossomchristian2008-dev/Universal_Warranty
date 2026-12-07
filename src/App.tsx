/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Plus,
  Search,
  Camera,
  FileText,
  Sparkles,
  Download,
  ExternalLink,
  Trash2,
  Edit3,
  Calendar,
  MapPin,
  Tag,
  ChevronRight,
  CheckCircle2,
  Printer,
  ArrowLeft,
  ZoomIn,
  HelpCircle,
  Upload,
  RefreshCw,
  User as UserIcon,
  LogOut,
  LogIn,
  Settings,
  Shield,
  Home,
  Lock,
  Mail,
  UserPlus
} from "lucide-react";

interface WarrantyItem {
  id: string;
  itemName: string;
  brand: string;
  modelNumber: string;
  serialNumber: string;
  purchaseDate: string; // YYYY-MM-DD
  warrantyMonths: number;
  room: string;
  replacementPart: string;
  notes: string;
  productPhoto?: string;
  billPhoto?: string;
}

interface UserProfile {
  name: string;
  email: string;
  avatar: string;
}

const ROOMS = ["All Rooms", "Kitchen", "Living Room", "Garage", "Office", "Laundry", "Other"];

export default function App() {
  // Auth state
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem("warranty_vault_current_user");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    return null; // Start logged out so new users see the clean Auth screen
  });

  // Auth screen mode ("signin" | "signup")
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [nameInput, setNameInput] = useState("");

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem("warranty_vault_current_user", JSON.stringify(currentUser));
    } else {
      localStorage.removeItem("warranty_vault_current_user");
    }
  }, [currentUser]);

  // Per-user item storage key
  const itemsStorageKey = currentUser ? `warranty_vault_items_${currentUser.email}` : "warranty_vault_items_guest";

  const [items, setItems] = useState<WarrantyItem[]>(() => {
    if (!currentUser) return [];
    const saved = localStorage.getItem(`warranty_vault_items_${currentUser.email}`);
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    return []; // Empty state for new accounts!
  });

  // Whenever user changes, reload their items
  useEffect(() => {
    if (currentUser) {
      const saved = localStorage.getItem(`warranty_vault_items_${currentUser.email}`);
      if (saved) {
        try { setItems(JSON.parse(saved)); } catch (e) { setItems([]); }
      } else {
        setItems([]);
      }
    } else {
      setItems([]);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(`warranty_vault_items_${currentUser.email}`, JSON.stringify(items));
    }
  }, [items, currentUser]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoom, setSelectedRoom] = useState("All Rooms");
  const [activeTab, setActiveTab] = useState<"vault" | "expiring" | "expired">("vault");

  // Modals / Views
  const [selectedItem, setSelectedItem] = useState<WarrantyItem | null>(null);
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Partial<WarrantyItem> | null>(null);
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Manual search modal state
  const [manualData, setManualData] = useState<{
    manualUrl?: string;
    supportPhone?: string;
    commonIssues?: string[];
    tips?: string;
  } | null>(null);
  const [isSearchingManual, setIsSearchingManual] = useState(false);

  // Calculate warranty status for an item
  const getWarrantyStatus = (purchaseDateStr: string, warrantyMonths: number) => {
    if (!purchaseDateStr) return { status: "safe", daysLeft: 999, expiryDate: new Date() };
    const purchase = new Date(purchaseDateStr);
    const expiry = new Date(purchase);
    expiry.setMonth(expiry.getMonth() + (warrantyMonths || 12));

    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (daysLeft < 0) {
      return { status: "expired", daysLeft: Math.abs(daysLeft), expiryDate: expiry };
    } else if (daysLeft <= 30) {
      return { status: "expiring", daysLeft, expiryDate: expiry };
    } else {
      return { status: "safe", daysLeft, expiryDate: expiry };
    }
  };

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.itemName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.modelNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.room.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesRoom = selectedRoom === "All Rooms" || item.room === selectedRoom;

      const { status } = getWarrantyStatus(item.purchaseDate, item.warrantyMonths);
      const matchesTab =
        activeTab === "vault" ||
        (activeTab === "expiring" && status === "expiring") ||
        (activeTab === "expired" && status === "expired");

      return matchesSearch && matchesRoom && matchesTab;
    });
  }, [items, searchQuery, selectedRoom, activeTab]);

  // Counts for badge notifications
  const counts = useMemo(() => {
    let safe = 0, expiring = 0, expired = 0;
    items.forEach((item) => {
      const { status } = getWarrantyStatus(item.purchaseDate, item.warrantyMonths);
      if (status === "safe") safe++;
      else if (status === "expiring") expiring++;
      else if (status === "expired") expired++;
    });
    return { total: items.length, safe, expiring, expired };
  }, [items]);

  // Handle AI Auto-Fill
  const handleAiScan = async (productPhotoBase64?: string, billPhotoBase64?: string) => {
    const pPhoto = productPhotoBase64 || editingItem?.productPhoto;
    const bPhoto = billPhotoBase64 || editingItem?.billPhoto;

    if (!pPhoto && !bPhoto) {
      alert("Please upload a product photo or receipt/bill photo first before running AI Scan.");
      return;
    }

    setIsAiScanning(true);
    try {
      const res = await fetch("/api/ai/extract-warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productPhoto: pPhoto, billPhoto: bPhoto }),
      });

      if (!res.ok) throw new Error("Failed to scan images");
      const data = await res.json();

      setEditingItem((prev) => ({
        ...prev,
        itemName: data.itemName || prev?.itemName || "New Appliance",
        brand: data.brand || prev?.brand || "Brand Name",
        modelNumber: data.modelNumber || prev?.modelNumber || "Model X",
        serialNumber: data.serialNumber || prev?.serialNumber || "Unknown",
        purchaseDate: data.purchaseDate || prev?.purchaseDate || new Date().toISOString().split("T")[0],
        warrantyMonths: data.warrantyMonths || prev?.warrantyMonths || 24,
        room: data.room || prev?.room || "Kitchen",
        replacementPart: data.replacementPart || prev?.replacementPart || "None",
        notes: data.notes || prev?.notes || "Auto-extracted with AI Gemini Vision",
        productPhoto: pPhoto || prev?.productPhoto,
        billPhoto: bPhoto || prev?.billPhoto,
      }));
    } catch (err) {
      console.error(err);
      alert("Could not automatically extract details from photos. Please fill in fields manually.");
    } finally {
      setIsAiScanning(false);
    }
  };

  // Handle file uploads to base64
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>, field: "productPhoto" | "billPhoto") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const updated = {
        ...editingItem,
        [field]: base64,
      };
      setEditingItem(updated);
      
      const pPhoto = field === "productPhoto" ? base64 : updated.productPhoto;
      const bPhoto = field === "billPhoto" ? base64 : updated.billPhoto;
      handleAiScan(pPhoto, bPhoto);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem?.itemName || !editingItem?.brand) {
      alert("Please provide at least an Item Name and Brand.");
      return;
    }

    const newItem: WarrantyItem = {
      id: editingItem.id || `item-${Date.now()}`,
      itemName: editingItem.itemName || "Appliance",
      brand: editingItem.brand || "Brand",
      modelNumber: editingItem.modelNumber || "Model",
      serialNumber: editingItem.serialNumber || "Unknown",
      purchaseDate: editingItem.purchaseDate || new Date().toISOString().split("T")[0],
      warrantyMonths: Number(editingItem.warrantyMonths) || 12,
      room: editingItem.room || "Kitchen",
      replacementPart: editingItem.replacementPart || "None",
      notes: editingItem.notes || "",
      productPhoto: editingItem.productPhoto,
      billPhoto: editingItem.billPhoto,
    };

    if (editingItem.id) {
      setItems(items.map((i) => (i.id === newItem.id ? newItem : i)));
    } else {
      setItems([newItem, ...items]);
    }

    setIsAddEditOpen(false);
    setEditingItem(null);
    setSelectedItem(newItem);
  };

  const handleDeleteItem = (id: string) => {
    if (confirm("Are you sure you want to remove this item from your vault?")) {
      setItems(items.filter((i) => i.id !== id));
      setSelectedItem(null);
    }
  };

  // Fetch manual info
  const fetchManualInfo = async (item: WarrantyItem) => {
    setIsSearchingManual(true);
    setManualData(null);
    try {
      const res = await fetch("/api/ai/find-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: item.brand,
          modelNumber: item.modelNumber,
          itemName: item.itemName,
        }),
      });
      if (!res.ok) throw new Error("Failed to search manual");
      const data = await res.json();
      setManualData(data);
    } catch (err) {
      console.error(err);
      setManualData({
        manualUrl: `https://www.google.com/search?q=${encodeURIComponent(item.brand + " " + item.modelNumber + " user manual PDF")}`,
        supportPhone: "Check manufacturer website",
        commonIssues: ["Review manufacturer FAQ and error code guide."],
        tips: "Keep your receipt and registration card in a safe place."
      });
    } finally {
      setIsSearchingManual(false);
    }
  };

  // If not signed in, show clean Sign In / Sign Up Screen
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl border border-slate-200">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4 shadow-inner">
              🛡️
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Warranty & Manual Vault</h1>
            <p className="text-xs text-slate-500 mt-1">Track your household appliances, electronics, and receipts securely.</p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-6">
            <button
              onClick={() => setAuthMode("signin")}
              className={`py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                authMode === "signin" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => setAuthMode("signup")}
              className={`py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                authMode === "signup" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Create Account
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!emailInput || !passwordInput) {
                alert("Please enter both email and password.");
                return;
              }
              const name = nameInput || emailInput.split("@")[0];
              setCurrentUser({
                name: name.charAt(0).toUpperCase() + name.slice(1),
                email: emailInput,
                avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(emailInput)}`
              });
            }}
            className="space-y-4"
          >
            {authMode === "signup" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="Alex Morgan"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer shadow-lg shadow-slate-900/10 mt-2"
            >
              {authMode === "signin" ? "Sign In to Vault" : "Create My Vault Account"}
            </button>
          </form>

          <div className="relative flex py-4 items-center">
            <div className="flex-grow border-t border-slate-200"></div>
            <span className="flex-shrink mx-4 text-xs text-slate-400 uppercase tracking-wider">or</span>
            <div className="flex-grow border-t border-slate-200"></div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCurrentUser({
                name: "Demo User",
                email: "demo.user@warrantyvault.app",
                avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=DemoUser"
              });
            }}
            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>Quick Demo Sign-In</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-24">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-xl shadow-inner">
            🛡️
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">Warranty & Manual Vault</h1>
            <p className="text-xs text-slate-500 hidden sm:block">Signed in as {currentUser.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setEditingItem({
                purchaseDate: new Date().toISOString().split("T")[0],
                warrantyMonths: 24,
                room: "Kitchen",
              });
              setIsAddEditOpen(true);
            }}
            className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl font-medium text-sm hover:bg-slate-800 transition-all shadow-sm active:scale-95 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>

          {/* User Profile & Sign Out */}
          <div className="flex items-center gap-2 bg-slate-100 pl-2 pr-3 py-1.5 rounded-2xl">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-7 h-7 rounded-xl object-cover bg-amber-100"
              referrerPolicy="no-referrer"
            />
            <span className="text-xs font-semibold text-slate-800 hidden md:inline truncate max-w-[100px]">
              {currentUser.name}
            </span>
            <button
              onClick={() => setCurrentUser(null)}
              className="ml-1 p-1.5 hover:bg-slate-200 text-slate-600 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6">
        {/* Banner Alert for Expiring or Expired */}
        {(counts.expiring > 0 || counts.expired > 0) && (
          <div className="mb-6 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-rose-500/10 border border-amber-200/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {counts.expiring > 0 && `${counts.expiring} warranty item(s) expiring soon`}
                  {counts.expiring > 0 && counts.expired > 0 && " • "}
                  {counts.expired > 0 && `${counts.expired} item(s) expired`}
                </h3>
                <p className="text-xs text-slate-600">Review claims or download replacement filter info before coverage ends.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {counts.expiring > 0 && (
                <button
                  onClick={() => setActiveTab("expiring")}
                  className="text-xs font-medium px-3 py-1.5 bg-amber-100 text-amber-800 rounded-lg hover:bg-amber-200 transition-colors cursor-pointer"
                >
                  View Expiring
                </button>
              )}
              {counts.expired > 0 && (
                <button
                  onClick={() => setActiveTab("expired")}
                  className="text-xs font-medium px-3 py-1.5 bg-rose-100 text-rose-800 rounded-lg hover:bg-rose-200 transition-colors cursor-pointer"
                >
                  View Expired
                </button>
              )}
            </div>
          </div>
        )}

        {/* Search and Tab Navigation Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-6">
          {/* Tabs */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm self-start">
            <button
              onClick={() => setActiveTab("vault")}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === "vault" ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Items ({counts.total})
            </button>
            <button
              onClick={() => setActiveTab("expiring")}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "expiring" ? "bg-amber-500 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Expiring</span>
              {counts.expiring > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === "expiring" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-800"}`}>
                  {counts.expiring}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("expired")}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "expired" ? "bg-rose-500 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Expired</span>
              {counts.expired > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === "expired" ? "bg-white/20 text-white" : "bg-rose-100 text-rose-800"}`}>
                  {counts.expired}
                </span>
              )}
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search appliances, brands, models..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Room Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 no-scrollbar">
          {ROOMS.map((room) => (
            <button
              key={room}
              onClick={() => setSelectedRoom(room)}
              className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                selectedRoom === room
                  ? "bg-slate-900 text-white shadow-md shadow-slate-900/10"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
              }`}
            >
              {room}
            </button>
          ))}
        </div>

        {/* Items Grid */}
        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center max-w-md mx-auto my-12 shadow-sm">
            <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl">
              📦
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">No items yet</h3>
            <p className="text-sm text-slate-500 mb-6">
              {searchQuery || selectedRoom !== "All Rooms"
                ? "No items match your current filter."
                : "Click + Add Item to track your first appliance, tool, or electronic device."}
            </p>
            <button
              onClick={() => {
                setEditingItem({
                  purchaseDate: new Date().toISOString().split("T")[0],
                  warrantyMonths: 24,
                  room: "Kitchen",
                });
                setIsAddEditOpen(true);
              }}
              className="bg-slate-900 text-white px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-slate-800 transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => {
              const { status, daysLeft, expiryDate } = getWarrantyStatus(item.purchaseDate, item.warrantyMonths);

              let badgeBg = "bg-emerald-50 text-emerald-700 border-emerald-200";
              let badgeDot = "bg-emerald-500";
              let badgeText = `${daysLeft} days warranty left`;

              if (status === "expiring") {
                badgeBg = "bg-amber-50 text-amber-700 border-amber-200";
                badgeDot = "bg-amber-500";
                badgeText = `Expiring in ${daysLeft} days`;
              } else if (status === "expired") {
                badgeBg = "bg-rose-50 text-rose-700 border-rose-200";
                badgeDot = "bg-rose-500";
                badgeText = `Expired (${daysLeft}d ago)`;
              }

              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col group"
                >
                  {/* Photo Thumbnail */}
                  <div className="relative h-48 bg-slate-100 overflow-hidden">
                    {item.productPhoto ? (
                      <img
                        src={item.productPhoto}
                        alt={item.itemName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 bg-slate-100 text-4xl">
                        🏠
                      </div>
                    )}

                    <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-xs px-3 py-1 rounded-full font-medium">
                      {item.room}
                    </div>

                    {item.billPhoto && (
                      <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-md text-slate-800 p-1.5 rounded-full shadow-sm" title="Receipt Attached">
                        <FileText className="w-4 h-4 text-slate-700" />
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        {item.brand} • {item.modelNumber}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-amber-600 transition-colors mb-2">
                        {item.itemName}
                      </h3>

                      <div className="text-xs text-slate-500 flex items-center gap-2 mb-4">
                        <span>Purchased {item.purchaseDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.warrantyMonths} mo warranty</span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${badgeBg}`}>
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className={`w-2 h-2 rounded-full ${badgeDot}`} />
                        <span>{badgeText}</span>
                      </div>
                      <span className="text-xs font-medium opacity-80">
                        Exp: {expiryDate.toISOString().split("T")[0]}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ITEM DETAILS MODAL */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-200 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSelectedItem(null)}
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-base font-bold text-slate-900">{selectedItem.itemName}</h2>
                  <p className="text-xs text-slate-500">{selectedItem.brand} — {selectedItem.modelNumber}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setEditingItem(selectedItem);
                    setSelectedItem(null);
                    setIsAddEditOpen(true);
                  }}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                  title="Edit Item"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDeleteItem(selectedItem.id)}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                  title="Delete Item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-6">
              {/* Photos Gallery */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 h-52 group">
                  {selectedItem.productPhoto ? (
                    <>
                      <img
                        src={selectedItem.productPhoto}
                        alt="Product"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        onClick={() => setZoomImage(selectedItem.productPhoto || null)}
                        className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md text-white p-2 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                      <Camera className="w-8 h-8 opacity-40" />
                      <span className="text-xs">No Product Photo</span>
                    </div>
                  )}
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] px-2.5 py-1 rounded-lg font-medium">
                    Product Photo
                  </div>
                </div>

                <div className="relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 h-52 group">
                  {selectedItem.billPhoto ? (
                    <>
                      <img
                        src={selectedItem.billPhoto}
                        alt="Bill / Receipt"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        onClick={() => setZoomImage(selectedItem.billPhoto || null)}
                        className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md text-white p-2 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                      <FileText className="w-8 h-8 opacity-40" />
                      <span className="text-xs">No Receipt / Bill Photo</span>
                    </div>
                  )}
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] px-2.5 py-1 rounded-lg font-medium">
                    Bill / Receipt
                  </div>
                </div>
              </div>

              {/* Warranty Expiry Status Box */}
              {(() => {
                const { status, daysLeft, expiryDate } = getWarrantyStatus(selectedItem.purchaseDate, selectedItem.warrantyMonths);
                let bg = "bg-emerald-50 border-emerald-200 text-emerald-900";
                let title = "Warranty Active & Safe";
                if (status === "expiring") {
                  bg = "bg-amber-50 border-amber-200 text-amber-900";
                  title = "Warranty Expiring Soon";
                } else if (status === "expired") {
                  bg = "bg-rose-50 border-rose-200 text-rose-900";
                  title = "Warranty Expired";
                }

                return (
                  <div className={`p-4 rounded-2xl border ${bg} flex items-center justify-between`}>
                    <div>
                      <div className="text-xs font-semibold opacity-70 uppercase">{title}</div>
                      <div className="text-lg font-bold">
                        {status === "expired" ? `Expired ${daysLeft} days ago` : `${daysLeft} days remaining`}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div>Purchase: {selectedItem.purchaseDate}</div>
                      <div>Expires: {expiryDate.toISOString().split("T")[0]}</div>
                    </div>
                  </div>
                );
              })()}

              {/* Details Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Brand</span>
                  <span className="font-semibold text-slate-800">{selectedItem.brand}</span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Model Number</span>
                  <span className="font-semibold text-slate-800">{selectedItem.modelNumber}</span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Serial Number</span>
                  <span className="font-semibold text-slate-800">{selectedItem.serialNumber}</span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Room Location</span>
                  <span className="font-semibold text-slate-800">{selectedItem.room}</span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Duration</span>
                  <span className="font-semibold text-slate-800">{selectedItem.warrantyMonths} Months</span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
                  <span className="text-xs text-slate-400 block mb-0.5">Replacement Part</span>
                  <span className="font-semibold text-slate-800 truncate block">{selectedItem.replacementPart}</span>
                </div>
              </div>

              {selectedItem.notes && (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 text-sm">
                  <span className="text-xs text-slate-400 block mb-1 font-medium">Notes & Receipt Info</span>
                  <p className="text-slate-700">{selectedItem.notes}</p>
                </div>
              )}

              {/* Manual & Support Section */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-3xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm">Official Manual & Support Assistant</h3>
                    <p className="text-xs text-slate-300">Find user manual PDFs, support numbers, and filter replacements via AI search.</p>
                  </div>
                  <button
                    onClick={() => fetchManualInfo(selectedItem)}
                    disabled={isSearchingManual}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSearchingManual ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{manualData ? "Search Again" : "Find Manual PDF"}</span>
                  </button>
                </div>

                {manualData && (
                  <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl space-y-3 text-xs border border-white/10 animate-in fade-in duration-300">
                    {manualData.manualUrl && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300 font-medium">User Manual Link:</span>
                        <a
                          href={manualData.manualUrl.startsWith("http") ? manualData.manualUrl : `https://www.google.com/search?q=${encodeURIComponent(selectedItem.brand + " " + selectedItem.modelNumber + " manual")}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-amber-400 hover:underline flex items-center gap-1 font-semibold"
                        >
                          <span>Open Manual / Search</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                    {manualData.supportPhone && (
                      <div>
                        <span className="text-slate-300 font-medium">Support Contact: </span>
                        <span>{manualData.supportPhone}</span>
                      </div>
                    )}
                    {manualData.tips && (
                      <div>
                        <span className="text-slate-300 font-medium">AI Maintenance Tip: </span>
                        <span>{manualData.tips}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    const printWindow = window.open("", "_blank");
                    if (printWindow) {
                      printWindow.document.write(`
                        <html>
                          <head>
                            <title>Warranty Claim Summary - ${selectedItem.itemName}</title>
                            <style>
                              body { font-family: sans-serif; padding: 40px; color: #111; max-width: 800px; margin: 0 auto; }
                              h1 { border-bottom: 2px solid #333; padding-bottom: 10px; }
                              .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 20px 0; }
                              .box { background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; }
                              .label { font-size: 12px; color: #64748b; text-transform: uppercase; }
                              .value { font-size: 16px; font-weight: bold; margin-top: 4px; }
                            </style>
                          </head>
                          <body>
                            <h1>🛡️ Warranty & Claim Summary</h1>
                            <h2>${selectedItem.itemName}</h2>
                            <div class="grid">
                              <div class="box"><div class="label">Brand</div><div class="value">${selectedItem.brand}</div></div>
                              <div class="box"><div class="label">Model Number</div><div class="value">${selectedItem.modelNumber}</div></div>
                              <div class="box"><div class="label">Serial Number</div><div class="value">${selectedItem.serialNumber}</div></div>
                              <div class="box"><div class="label">Room Location</div><div class="value">${selectedItem.room}</div></div>
                              <div class="box"><div class="label">Purchase Date</div><div class="value">${selectedItem.purchaseDate}</div></div>
                              <div class="box"><div class="label">Warranty Duration</div><div class="value">${selectedItem.warrantyMonths} Months</div></div>
                              <div class="box" style="grid-column: span 2;"><div class="label">Replacement Part / Filter</div><div class="value">${selectedItem.replacementPart}</div></div>
                            </div>
                            <div class="box"><div class="label">Notes / Receipt Info</div><div class="value" style="font-weight: normal;">${selectedItem.notes || "None"}</div></div>
                            <p style="margin-top: 40px; font-size: 12px; color: #64748b; text-align: center;">Generated securely from Warranty & Manual Vault</p>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
                      printWindow.print();
                    }
                  }}
                  className="flex-1 bg-slate-900 text-white py-3 px-4 rounded-xl font-medium text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Download Claim Summary</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT ITEM MODAL */}
      {isAddEditOpen && editingItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-200 flex items-center justify-between z-10">
              <h2 className="text-base font-bold text-slate-900">
                {editingItem.id ? "Edit Item Details" : "Add New Appliance / Tool"}
              </h2>
              <button
                onClick={() => {
                  setIsAddEditOpen(false);
                  setEditingItem(null);
                }}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveItem} className="p-6 space-y-5">
              {/* AI Auto-Fill Action Banner */}
              <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-200/60 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">Auto-Fill Details with AI</h4>
                    <p className="text-[11px] text-slate-600">Upload photos below to instantly read name, brand, model & warranty.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAiScan()}
                  disabled={isAiScanning}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isAiScanning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{isAiScanning ? "Scanning..." : "Run AI Scan"}</span>
                </button>
              </div>

              {/* Photo Upload Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Product Photo</label>
                  <label className="border-2 border-dashed border-slate-200 hover:border-slate-300 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 transition-colors h-32 relative overflow-hidden group">
                    {editingItem.productPhoto ? (
                      <img src={editingItem.productPhoto} alt="Product" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <>
                        <Upload className="w-5 h-5 text-slate-400 mb-1 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-medium text-slate-600">Upload Product Photo</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e, "productPhoto")}
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Bill / Receipt Photo</label>
                  <label className="border-2 border-dashed border-slate-200 hover:border-slate-300 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 transition-colors h-32 relative overflow-hidden group">
                    {editingItem.billPhoto ? (
                      <img src={editingItem.billPhoto} alt="Bill" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <>
                        <FileText className="w-5 h-5 text-slate-400 mb-1 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-medium text-slate-600">Upload Receipt / Bill</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e, "billPhoto")}
                    />
                  </label>
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cordless Stick Vacuum"
                    value={editingItem.itemName || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, itemName: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Brand *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dyson"
                      value={editingItem.brand || ""}
                      onChange={(e) => setEditingItem({ ...editingItem, brand: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Model Number</label>
                    <input
                      type="text"
                      placeholder="e.g. V15 Detect"
                      value={editingItem.modelNumber || ""}
                      onChange={(e) => setEditingItem({ ...editingItem, modelNumber: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Serial Number</label>
                    <input
                      type="text"
                      placeholder="e.g. DY449012"
                      value={editingItem.serialNumber || ""}
                      onChange={(e) => setEditingItem({ ...editingItem, serialNumber: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Room Location</label>
                    <select
                      value={editingItem.room || "Kitchen"}
                      onChange={(e) => setEditingItem({ ...editingItem, room: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {ROOMS.filter((r) => r !== "All Rooms").map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Date</label>
                    <input
                      type="date"
                      value={editingItem.purchaseDate || new Date().toISOString().split("T")[0]}
                      onChange={(e) => setEditingItem({ ...editingItem, purchaseDate: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty Duration (Months)</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={editingItem.warrantyMonths ?? 24}
                      onChange={(e) => setEditingItem({ ...editingItem, warrantyMonths: Number(e.target.value) })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recommended Replacement Part / Filter</label>
                  <input
                    type="text"
                    placeholder="e.g. HEPA Filter H13"
                    value={editingItem.replacementPart || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, replacementPart: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes & Details</label>
                  <textarea
                    rows={2}
                    placeholder="Add store name, receipt details, or warranty notes..."
                    value={editingItem.notes || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddEditOpen(false);
                    setEditingItem(null);
                  }}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-medium text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-medium text-sm transition-colors cursor-pointer shadow-sm"
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ZOOM IMAGE MODAL */}
      {zoomImage && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setZoomImage(null)}>
          <div className="relative max-w-4xl max-h-[90vh]">
            <img src={zoomImage} alt="Zoomed view" className="max-w-full max-h-[90vh] rounded-2xl object-contain shadow-2xl" referrerPolicy="no-referrer" />
            <button
              onClick={() => setZoomImage(null)}
              className="absolute top-4 right-4 bg-white/20 hover:bg-white/40 text-white p-2.5 rounded-full transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
