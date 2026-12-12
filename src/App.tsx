import { Routes, Route, Navigate } from "react-router";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import Services from "./pages/Services";
import Sale from "./pages/Sale";
import Debts from "./pages/Debts";
import Purchases from "./pages/Purchases";
import Finance from "./pages/Finance";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Dashboard />} />
      <Route path="/inventory" element={<Inventory />} />
      <Route path="/services" element={<Services />} />
      <Route path="/sale" element={<Sale />} />
      <Route path="/debts" element={<Debts />} />
      <Route path="/purchases" element={<Purchases />} />
      <Route path="/finance" element={<Finance />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
