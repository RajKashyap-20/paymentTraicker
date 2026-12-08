import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

export default function Login() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      if (mode === "login") await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(
        err.response?.data?.message
        || (err.code === "ERR_NETWORK" ? `Cannot reach ${api.defaults.baseURL}. Check that the API is running and VITE_API_URL is correct.` : err.message)
        || "Unable to continue"
      );
    }
  };
  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand"><span>₹</span> SpendSense</div>
        <h1>{mode === "login" ? "Welcome back" : "Create account"}</h1>
        {mode === "register" && <label>Name<input required value={form.name} onChange={(e) => setForm({...form, name:e.target.value})} /></label>}
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({...form, email:e.target.value})} /></label>
        <label>Password<input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({...form, password:e.target.value})} /></label>
        {error && <div className="error">{error}</div>}
        <button className="primary" type="submit">{mode === "login" ? "Log in" : "Register"}</button>
        <button className="link" type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "New here? Create an account" : "Already registered? Log in"}
        </button>
      </form>
    </div>
  );
}
