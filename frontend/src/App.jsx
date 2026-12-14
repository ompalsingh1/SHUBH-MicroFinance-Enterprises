import logo from "./assets/logo.png";
import CustomerStatementPrint from "./components/CustomerStatementPrint";
import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Contact,
  HandCoins,
  Wallet,
  LogOut,
  Search,
  Plus,
  UserRound,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ArrowLeft,
  ArrowRight,
  Upload,
  Eye,
  Trash2,
  Bell,
} from "lucide-react";
import api from "./api";

const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(n || 0));
const date = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
const fileUrl = (name) =>
  name ? `http://localhost:5000/api/files/${encodeURIComponent(name)}` : "";
function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("lms_user"));
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState("dashboard");
  const [authScreen, setAuthScreen] = useState("landing");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState("");
  const [employees, setEmployees] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    employees: 0,
    customers: 0,
    loans: 0,
    collected: 0,
  });
  const [search, setSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [overdueNotifications, setOverdueNotifications] = useState([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [readNotifications, setReadNotifications] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("lms_read_overdue") || "[]"));
    } catch {
      return new Set();
    }
  });

  const logout = () => {
    localStorage.removeItem("lms_token");
    localStorage.removeItem("lms_user");
    setUser(null);
    setPage("dashboard");
    setAuthScreen("landing");
  };

  useEffect(() => {
    const handleSessionExpired = () => {
      logout();
      setError("Your session has expired. Please log in again.");
    };

    window.addEventListener("session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener("session-expired", handleSessionExpired);
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("lms_token");

    if (!token) return;

    let timeoutId;

    try {
      const payload = JSON.parse(atob(token.split(".")[1]));

      if (!payload.exp) {
        window.dispatchEvent(new Event("session-expired"));
        return;
      }

      const remainingTime = payload.exp * 1000 - Date.now();

      if (remainingTime <= 0) {
        window.dispatchEvent(new Event("session-expired"));
        return;
      }

      timeoutId = window.setTimeout(
        () => {
          window.dispatchEvent(new Event("session-expired"));
        },
        Math.min(remainingTime, 2147483647),
      );
    } catch {
      window.dispatchEvent(new Event("session-expired"));
    }

    return () => window.clearTimeout(timeoutId);
  }, [user]);

  const login = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      const { data } = await api.post("/auth/login", {
        identifier: form.get("identifier"),
        password: form.get("password"),
      });
      localStorage.setItem("lms_token", data.token);
      localStorage.setItem("lms_user", JSON.stringify(data.user));
      setUser(data.user);
      setPage("dashboard");
    } catch (err) {
      setError(
        err.response?.data?.message || "Login failed. Check the backend.",
      );
    } finally {
      setLoading(false);
    }
  };
  const refresh = async () => {
    if (!user) return;
    setLoadingData("dashboard");
    try {
      const { data } = await api.get("/dashboard");
      setSummary(data.summary);
      setPayments(data.recentPayments);
      setOverdueNotifications(
        [...(data.overdue || [])].sort(
          (a, b) => new Date(b.dueDate) - new Date(a.dueDate),
        ),
      );
      if (user.role === "employee") {
        const { data: customerData } = await api.get("/customers");
        setCustomers(customerData);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not load data.");
    } finally {
      setLoadingData("");
    }
  };
  useEffect(() => {
    refresh();
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const intervalId = window.setInterval(refresh, 60000);
    return () => window.clearInterval(intervalId);
  }, [user]);
  useEffect(() => {
    if (!user || user.role !== "owner") return;
    const loadPageData = async () => {
      const pageLoads = ["employees", "customers", "loans", "payments"];
      if (!pageLoads.includes(page)) return;
      setLoadingData(page);
      try {
        if (page === "employees") {
          const { data } = await api.get("/employees");
          setEmployees(data);
        } else if (["customers", "loans"].includes(page)) {
          const { data } = await api.get("/customers");
          setCustomers(data);
        } else if (page === "payments") {
          const { data } = await api.get("/payments");
          setPayments(data);
        }
      } catch (err) {
        setError(err.response?.data?.message || "Could not load data.");
      } finally {
        setLoadingData("");
      }
    };
    loadPageData();
  }, [page, user]);
  const openCustomer = async (id) => {
    setLoadingData("customer-detail");
    setSelectedCustomer(null);
    setPage("customer-detail");
    try {
      const { data } = await api.get(`/customers/${id}`);
      setSelectedCustomer(data);
      setPage("customer-detail");
    } catch (e) {
      setError(e.response?.data?.message || "Could not load customer.");
      setPage(user?.role === "owner" ? "customers" : "dashboard");
    } finally {
      setLoadingData("");
    }
  };
  const deleteCustomer = async (customer) => {
    const confirmed = window.confirm(
      `Permanently delete ${customer.name}?\n\n` +
        "This will also delete their loans, installments, " +
        "payment history and uploaded documents. This cannot be undone.",
    );

    if (!confirmed) return;

    try {
      setError("");
      await api.delete(`/customers/${customer._id}`);
      await refresh();
      setSelectedCustomer(null);
      setPage("customers");
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete customer.");
    }
  };

  const openEmployee = async (id) => {
    setLoadingData("employee-detail");
    setSelectedEmployee(null);
    setPage("employee-detail");
    try {
      const { data } = await api.get(`/employees/${id}`);
      setSelectedEmployee(data);
      setPage("employee-detail");
    } catch (e) {
      setError(e.response?.data?.message || "Could not load employee.");
      setPage("employees");
    } finally {
      setLoadingData("");
    }
  };

  const toggleEmployeeStatus = async (employee) => {
    const nextActive = !employee.active;
    const action = nextActive ? "reactivate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${employee.name}?\n\n` +
        "Their customer, loan and payment records will remain unchanged.",
    );

    if (!confirmed) return;

    try {
      setError("");

      await api.patch(`/employees/${employee._id}/status`, {
        active: nextActive,
      });

      await refresh();

      if (selectedEmployee?.employee?._id === employee._id) {
        const { data } = await api.get(`/employees/${employee._id}`);
        setSelectedEmployee(data);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not update employee status.",
      );
    }
  };

  if (!user && authScreen === "landing")
    return (
      <div className="landing-page">
        <header className="landing-header">
          <a className="landing-brand" href="/" aria-label="SHUBH home">
            <img src={logo} alt="" />
            <span>
              <b>SHUBH</b>
              <small>Micro Finance &amp; Enterprises</small>
            </span>
          </a>
          <button className="primary landing-login" onClick={() => setAuthScreen("login")}>
            Employee Login <ArrowRight size={16} />
          </button>
        </header>
        <main className="landing-content">
          <section className="landing-hero">
            <div className="landing-copy">
              <p className="eyebrow">SHUBH MICRO FINANCE &amp; ENTERPRISES</p>
              <h1>Simple tools for everyday lending.</h1>
              <p className="landing-description">
                Keep customer records, track loan installments, and record
                collections in one secure workspace.
              </p>
              <button className="primary landing-cta" onClick={() => setAuthScreen("login")}>
                Sign in to your workspace <ArrowRight size={17} />
              </button>
            </div>
            <div className="landing-visual" aria-hidden="true">
              <div className="landing-visual-logo"><img src={logo} alt="" /></div>
              <div className="landing-visual-caption">
                <span className="landing-status-dot" />
                Your lending workspace
              </div>
              <div className="landing-visual-card">
                <span>Built around your daily work</span>
                <div><Contact size={18} /> Customer records</div>
                <div><HandCoins size={18} /> Loan tracking</div>
                <div><Wallet size={18} /> Payment collection</div>
              </div>
            </div>
          </section>
          <footer className="landing-footer">
            © {new Date().getFullYear()}–{new Date().getFullYear() + 5} SHUBH Micro Finance &amp; Enterprises. All rights reserved.
          </footer>
        </main>
      </div>
    );

  if (!user)
    return (
      <main className="login-wrap">
        <button className="text-button login-back" onClick={() => { setError(""); setAuthScreen("landing"); }}>
          <ArrowLeft size={16} /> Back to home
        </button>
        <form className="login-card" onSubmit={login}>
          <div className="brand-mark small-mark">
            <img src={logo} alt="SHUBH Logo" className="brand-logo-img" />
          </div>
          <h2>SHUBH MICRO FINANCE & ENTERPRISES</h2>
          <h3>Welcome back</h3>

          <label>
            Email or phone number
            <input
              name="identifier"
              required
              placeholder="Enter email or phone"
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              required
              type="password"
              placeholder="Enter password"
              autoComplete="current-password"
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary full" disabled={loading}>
            {loading ? "Signing in…" : "Login"}
          </button>
        </form>
      </main>
    );

  const owner = user.role === "owner";
  const filteredCustomers = customers.filter((c) =>
    `${c.name} ${c.phone} ${c.employee?.name || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const filteredEmployees = employees.filter((e) =>
    e.name.toLowerCase().includes(search.toLowerCase()),
  );
  const nav = owner
    ? [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "employees", label: "Employees", icon: Users },
        { id: "customers", label: "Customers", icon: Contact },
        { id: "loans", label: "Loans", icon: HandCoins },
        { id: "payments", label: "Payments", icon: Wallet },
      ]
    : [];

  const image = (name, size = 42) =>
    name ? (
      <AuthImage filename={name} size={size} />
    ) : (
      <div className="avatar placeholder" style={{ width: size, height: size }}>
        <UserRound />
      </div>
    );

  const go = (p) => {
    setError("");
    setSearch("");
    setPage(p);
  };

  const doCreateEmployee = async (e) => {
    e.preventDefault();

    const formElement = e.currentTarget;
    const form = new FormData(formElement);

    try {
      await api.post("/employees", form);

      // Reset the saved form safely
      formElement.reset();

      // Go to the employee list first
      go("employees");

      // Refresh list and dashboard data
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create employee.");
    }
  };

  const doCreateCustomer = async (e) => {
    e.preventDefault();

    const formElement = e.currentTarget;
    const form = new FormData(formElement);

    try {
      await api.post("/customers", form);

      formElement.reset();

      go("dashboard");

      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create customer.");
    }
  };

  const recordPayment = async (loan, installment) => {
    const remaining = Math.max(
      0,
      Math.round((installment.amount - installment.paidAmount) * 100) / 100,
    );
    const raw = window.prompt(
      `${owner ? "Owner received" : "Installment"} ${installment.number}: due ${money(remaining)}. Enter cash received:`,
      remaining.toFixed(2),
    );
    if (raw === null) return;
    try {
      await api.post("/payments", {
        loanId: loan._id,
        installmentId: installment._id,
        amount: Number(raw),
      });
      await openCustomer(selectedCustomer.customer._id);
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Could not record payment.");
    }
  };
  const title =
    {
      dashboard: "Dashboard",
      employees: "Employees",
      customers: "Customers",
      loans: "Loans",
      payments: "Payments",
      "add-employee": "Add Employee",
      "add-customer": "Add Customer",
      "customer-detail": "Customer Details",
      "employee-detail": "Employee Details",
    }[page] || "Dashboard";
  return (
    <div className={`app-shell ${!owner ? "employee-shell" : ""}`}>
      {owner && (
        <aside className="sidebar">
          <div className="side-brand">
            <div className="brand-mark small-mark">
              <img src={logo} alt="SHUBH Logo" className="brand-logo-img" />
            </div>
            <div>
              <h2>SHUBH</h2>
              <p>Micro Finance & Enterprises</p>
            </div>
          </div>
          <div className="nav-label">WORKSPACE</div>
          {nav.map((n) => (
            <button
              key={n.id}
              className={`nav-item ${page === n.id ? "active" : ""}`}
              onClick={() => go(n.id)}
            >
              <n.icon size={18} />
              {n.label}
            </button>
          ))}
          <div className="side-bottom">
            <button className="nav-item" onClick={logout}>
              <LogOut size={18} />
              Sign out
            </button>
          </div>
        </aside>
      )}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            {owner ? (
              <>
                <p className="eyebrow">OWNER WORKSPACE</p>
                <h1>{title}</h1>
                <p className="muted">
                  Manage your lending operations in one place.
                </p>
              </>
            ) : (
              <div className="employee-topbar-brand">
                <img
                  src={logo}
                  alt="SHUBH Logo"
                  className="employee-topbar-logo"
                />

                <div>
                  <h1>SHUBH</h1>
                  <p>MICRO FINANCE &amp; ENTERPRISES</p>
                </div>
              </div>
            )}
          </div>

          <div className="top-actions">
            <span className="date-chip">
              <CalendarDays size={16} />
              {date(new Date())}
            </span>

            <div className="notification-wrap">
              <button
                type="button"
                className="icon-button notification-button"
                title="Overdue payment notifications"
                aria-expanded={notificationOpen}
                onClick={() => setNotificationOpen((open) => !open)}
              >
                <Bell size={20} />
                {overdueNotifications.filter(
                  (item) => !readNotifications.has(item.id),
                ).length > 0 && (
                  <span className="notification-badge">
                    {overdueNotifications.filter(
                      (item) => !readNotifications.has(item.id),
                    ).length}
                  </span>
                )}
              </button>

              {notificationOpen && (
                <div className="notification-panel">
                  <div className="notification-heading">
                    <div>
                      <b>Overdue Payments</b>
                      <small>{overdueNotifications.length} overdue installment(s)</small>
                    </div>
                    {overdueNotifications.length > 0 && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          const next = new Set(readNotifications);
                          overdueNotifications.forEach((item) => next.add(item.id));
                          setReadNotifications(next);
                          localStorage.setItem(
                            "lms_read_overdue",
                            JSON.stringify([...next]),
                          );
                        }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="notification-list">
                    {overdueNotifications.length ? (
                      overdueNotifications.slice(0, 20).map((item) => (
                        <button
                          type="button"
                          className={`notification-item ${
                            readNotifications.has(item.id) ? "read" : ""
                          }`}
                          key={item.id}
                          onClick={() => {
                            const next = new Set(readNotifications);
                            next.add(item.id);
                            setReadNotifications(next);
                            localStorage.setItem(
                              "lms_read_overdue",
                              JSON.stringify([...next]),
                            );
                            setNotificationOpen(false);
                            openCustomer(item.customerId);
                          }}
                        >
                          <span className="notification-icon">
                            <HandCoins size={17} />
                          </span>
                          <span className="notification-copy">
                            <b>{item.customerName}</b>
                            <small>
                              Installment #{item.installmentNumber} · Due {date(item.dueDate)}
                            </small>
                            <strong>
                              {money(item.remaining)} overdue
                            </strong>
                            {item.customerPhone && (
                              <small>{item.customerPhone}</small>
                            )}
                            {owner && item.employeeName && (
                              <small>Handled by {item.employeeName}</small>
                            )}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="notification-empty">
                        <CheckCircle2 size={24} />
                        <span>No overdue payments</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="user-chip">
              {image(user.photo, 38)}
              <div>
                <b>{user.name}</b>
                <small>{user.role}</small>
              </div>
            </div>

            <button className="icon-button" title="Sign out" onClick={logout}>
              <LogOut size={20} />
            </button>
          </div>
        </header>
        {error && (
          <div className="alert">
            <span>{error}</span>
            <button onClick={() => setError("")}>×</button>
          </div>
        )}
        {page === "dashboard" && loadingData === "dashboard" && (
          <PageSkeleton kind="dashboard" />
        )}
        {page === "employees" && loadingData === "employees" && owner && (
          <PageSkeleton kind="cards" />
        )}
        {page === "customers" && loadingData === "customers" && owner && (
          <PageSkeleton kind="cards" />
        )}
        {page === "loans" && loadingData === "loans" && owner && (
          <PageSkeleton kind="table" />
        )}
        {page === "payments" && loadingData === "payments" && (
          <PageSkeleton kind="table" />
        )}
        {page === "customer-detail" && loadingData === "customer-detail" && (
          <PageSkeleton kind="details" />
        )}
        {page === "employee-detail" && loadingData === "employee-detail" && (
          <PageSkeleton kind="details" />
        )}
        {page === "dashboard" && owner && loadingData !== "dashboard" && (
          <>
            <section className="welcome-panel">
              <div>
                <p className="eyebrow light">OVERVIEW</p>
                <h2>
                  Good{" "}
                  {new Date().getHours() < 12
                    ? "morning"
                    : new Date().getHours() < 17
                      ? "afternoon"
                      : "evening"}
                  , {user.name.split(" ")[0]}
                </h2>
                <p>Here’s what’s happening with your loan portfolio today.</p>
              </div>
              <div className="welcome-custom-logo">
                <img src={logo} alt="SHUBH Logo" />
              </div>
            </section>
            <section className="stats-grid">
              {[
                {
                  label: "Total Employees",
                  value: summary.employees,
                  icon: Users,
                  tint: "blue",
                },
                {
                  label: "Total Customers",
                  value: summary.customers,
                  icon: Contact,
                  tint: "purple",
                },
                {
                  label: "Total Loans",
                  value: summary.loans,
                  icon: HandCoins,
                  tint: "green",
                },
                {
                  label: "Payments Collected",
                  value: money(summary.collected),
                  icon: Wallet,
                  tint: "orange",
                },
              ].map((s) => (
                <div className="stat-card" key={s.label}>
                  <div className={`stat-icon ${s.tint}`}>
                    <s.icon />
                  </div>
                  <p>{s.label}</p>
                  <h2>{s.value}</h2>
                </div>
              ))}
            </section>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Recent Payments</h2>
                  <p className="muted">
                    Latest cash collections recorded in the system.
                  </p>
                </div>
                <button className="text-button" onClick={() => go("payments")}>
                  View all
                </button>
              </div>
              <PaymentTable payments={payments.slice(0, 6)} />
            </section>
          </>
        )}
        {page === "dashboard" && !owner && loadingData !== "dashboard" && (
          <>
            <section className="welcome-panel">
              <div>
                <p className="eyebrow light">YOUR WORKSPACE</p>
                <h2>
                  Good{" "}
                  {new Date().getHours() < 12
                    ? "morning"
                    : new Date().getHours() < 17
                      ? "afternoon"
                      : "evening"}
                  , {user.name.split(" ")[0]}
                </h2>
                <p>Manage your customers and collect installments.</p>
              </div>
              <div className="welcome-custom-logo">
                <img src={logo} alt="SHUBH Logo" />
              </div>
            </section>
            <section className="stats-grid three">
              {[
                {
                  label: "My Customers",
                  value: customers.length,
                  icon: Contact,
                  tint: "blue",
                },
                {
                  label: "My Loans",
                  value: customers.filter((c) => c.loan).length,
                  icon: HandCoins,
                  tint: "green",
                },
                {
                  label: "Cash Collected",
                  value: money(payments.reduce((s, p) => s + p.amount, 0)),
                  icon: Wallet,
                  tint: "orange",
                },
              ].map((s) => (
                <div className="stat-card" key={s.label}>
                  <div className={`stat-icon ${s.tint}`}>
                    <s.icon />
                  </div>
                  <p>{s.label}</p>
                  <h2>{s.value}</h2>
                </div>
              ))}
            </section>

            <div className="quick-actions">
              <button
                type="button"
                className="primary"
                onClick={() => go("add-customer")}
              >
                <Plus size={18} /> Add Customer
              </button>
            </div>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Find My Customer</h2>
                  <p className="muted">
                    Search by customer name or phone number.
                  </p>
                </div>
              </div>

              <div className="customer-search-box">
                <Search size={19} />
                <input
                  type="search"
                  placeholder="Enter customer name or phone number..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                />
              </div>

              <CustomerGrid
                customers={customers.filter((customer) => {
                  const query = customerSearch.trim().toLowerCase();

                  if (!query) return true;

                  return (
                    customer.name?.toLowerCase().includes(query) ||
                    customer.phone?.toLowerCase().includes(query)
                  );
                })}
                onOpen={openCustomer}
                image={image}
              />

              {customerSearch.trim() &&
                !customers.some((customer) => {
                  const query = customerSearch.trim().toLowerCase();

                  return (
                    customer.name?.toLowerCase().includes(query) ||
                    customer.phone?.toLowerCase().includes(query)
                  );
                }) && <p className="muted">No matching customers found.</p>}
            </section>
          </>
        )}
        {page === "employees" && owner && loadingData !== "employees" && (
          <>
            <div className="toolbar">
              <div className="searchbox">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee by name..."
                />
              </div>
              <button className="primary" onClick={() => go("add-employee")}>
                <Plus size={18} /> Add Employee
              </button>
            </div>

            <div className="employee-grid">
              {filteredEmployees.map((e) => (
                <div className="employee-card-wrap" key={e._id}>
                  <button
                    type="button"
                    className="employee-card"
                    onClick={() => openEmployee(e._id)}
                  >
                    {image(e.photo, 54)}

                    <div className="card-main">
                      <b>{e.name}</b>
                      <small>{e.phone}</small>

                      <div className="mini-stats">
                        <span>{e.customerCount} customers</span>
                        <span>{e.loanCount} loans</span>
                      </div>

                      <span
                        className={`employee-status ${e.active !== false ? "is-active" : "is-inactive"}`}
                      >
                        {e.active !== false ? "Active" : "Deactivated"}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`employee-status-button ${e.active !== false ? "deactivate" : "activate"}`}
                    onClick={() => toggleEmployeeStatus(e)}
                  >
                    {e.active !== false
                      ? "Deactivate Access"
                      : "Activate Access"}
                  </button>
                </div>
              ))}
            </div>

            {!filteredEmployees.length && <Empty text="No employees found." />}
          </>
        )}
        {page === "add-employee" && owner && (
          <section className="panel narrow">
            <div className="panel-heading">
              <div>
                <h2>Create Employee</h2>
                <p className="muted">
                  Employee can sign in using email or phone.
                </p>
              </div>
            </div>
            <form className="form-grid" onSubmit={doCreateEmployee}>
              <label>
                Employee name
                <input name="name" required />
              </label>
              <label>
                Phone number
                <input name="phone" required type="tel" />
              </label>
              <label>
                Email address
                <input name="email" required type="email" />
              </label>
              <label>
                Password
                <input name="password" required type="password" minLength="8" />
              </label>
              <label className="span-two">
                Employee photo
                <input name="photo" type="file" accept="image/*" />
              </label>
              <div className="span-two form-actions">
                <button
                  className="secondary"
                  type="button"
                  onClick={() => go("employees")}
                >
                  Cancel
                </button>
                <button className="primary">Save Employee</button>
              </div>
            </form>
          </section>
        )}
        {page === "customers" && owner && loadingData !== "customers" && (
          <>
            <div className="toolbar">
              <div className="searchbox">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer name or phone..."
                />
              </div>
              <span className="muted">
                {filteredCustomers.length} customers
              </span>
            </div>
            <CustomerGrid
              customers={filteredCustomers}
              onOpen={openCustomer}
              image={image}
              owner={owner}
              onDelete={deleteCustomer}
            />
          </>
        )}
        {page === "loans" && owner && loadingData !== "loans" && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>All Loans</h2>
                <p className="muted">Loans created by all employees.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Employee</th>
                    <th>Principal</th>
                    <th>Interest</th>
                    <th>Total payable</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {customers
                    .filter((c) => c.loan)
                    .sort((a, b) => {
                      if (a.loan.status === b.loan.status) {
                        return (
                          new Date(b.loan.createdAt || b.createdAt) -
                          new Date(a.loan.createdAt || a.createdAt)
                        );
                      }
                      if (a.loan.status === "Completed") return -1;
                      if (b.loan.status === "Completed") return 1;
                      return 0;
                    })
                    .map((c) => (
                      <tr key={c._id}>
                        <td>
                          <button
                            className="link-button"
                            onClick={() => openCustomer(c._id)}
                          >
                            {c.name}
                          </button>
                        </td>
                        <td>{c.employee?.name || "—"}</td>
                        <td>{money(c.loan.principal)}</td>
                        <td>{money(c.loan.interest)}</td>
                        <td>{money(c.loan.totalPayable)}</td>
                        <td>
                          <span className="status">{c.loan.status}</span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {page === "payments" && loadingData !== "payments" && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Payment History</h2>
                <p className="muted">
                  Cash payments recorded against installments.
                </p>
              </div>
            </div>
            <PaymentTable payments={payments} />
          </section>
        )}
        {page === "add-customer" && !owner && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Add Customer & Loan</h2>
                <p className="muted">
                  Customer, guarantor and loan details in one form.
                </p>
              </div>
            </div>
            <form
              className="form-grid"
              onSubmit={doCreateCustomer}
              encType="multipart/form-data"
            >
              <h3 className="span-two section-title">Customer details</h3>
              <label>
                Full name
                <input name="name" required />
              </label>
              <label>
                Phone number
                <input name="phone" required type="tel" />
              </label>
              <label className="span-two">
                Complete address
                <textarea name="address" required rows="2" />
              </label>
              <h3 className="span-two section-title">Customer documents</h3>
              <UploadField name="customerAadhaar" label="Aadhaar photo" />
              <UploadField name="customerPan" label="PAN photo" />
              <UploadField name="customerPhoto" label="Customer photo" />
              <UploadField
                name="customerPassbook"
                label="Bank passbook photo"
              />
              <h3 className="span-two section-title">Guarantor details</h3>
              <label>
                Full name
                <input name="guarantorName" required />
              </label>
              <label>
                Phone number
                <input name="guarantorPhone" required type="tel" />
              </label>
              <label className="span-two">
                Complete address
                <textarea name="guarantorAddress" required rows="2" />
              </label>
              <h3 className="span-two section-title">Guarantor documents</h3>
              <UploadField name="guarantorAadhaar" label="Aadhaar photo" />
              <UploadField name="guarantorPan" label="PAN photo" />
              <UploadField name="guarantorPhoto" label="Guarantor photo" />
              <UploadField
                name="guarantorPassbook"
                label="Bank passbook photo"
              />
              <h3 className="span-two section-title">Loan details</h3>
              <label>
                Loan amount (₹)
                <input
                  name="principal"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Interest amount (₹)
                <input
                  name="interest"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Duration
                <input name="durationValue" type="number" min="1" required />
              </label>
              <label>
                Duration unit
                <select name="durationUnit">
                  <option value="days">Days</option>
                  <option value="weeks">Weeks</option>
                  <option value="months">Months</option>
                  <option value="years">Years</option>
                  <option value="custom">Custom (days)</option>
                </select>
              </label>
              <label>
                Installment frequency
                <select name="frequency">
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="custom">Custom (days)</option>
                </select>
              </label>
              <label>
                Custom interval (days)
                <input
                  name="customDays"
                  type="number"
                  min="1"
                  placeholder="Only for custom frequency"
                />
              </label>
              <label>
                First installment date
                <input
                  name="startDate"
                  type="date"
                  required
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </label>
              <div className="span-two form-actions">
                <button
                  className="secondary"
                  type="button"
                  onClick={() => go("dashboard")}
                >
                  Cancel
                </button>
                <button className="primary">
                  <Plus size={17} /> Save Customer & Loan
                </button>
              </div>
            </form>
          </section>
        )}
        {page === "customer-detail" && selectedCustomer && loadingData !== "customer-detail" && (
          <CustomerDetails
            data={selectedCustomer}
            image={image}
            recordPayment={recordPayment}
            owner={owner}
            go={go}
          />
        )}
        {page === "employee-detail" && selectedEmployee && owner && loadingData !== "employee-detail" && (
          <section className="panel">
            <button className="text-button" onClick={() => go("employees")}>
              <ArrowLeft size={16} /> Back to employees
            </button>
            <div className="profile-header">
              {image(selectedEmployee.employee.photo, 68)}
              <div>
                <h2>{selectedEmployee.employee.name}</h2>
                <p className="muted">
                  {selectedEmployee.employee.email} ·{" "}
                  {selectedEmployee.employee.phone}
                </p>
              </div>
            </div>
            <section className="stats-grid two">
              <div className="stat-card">
                <p>Total Customers</p>
                <h2>{selectedEmployee.customers.length}</h2>
              </div>
              <div className="stat-card">
                <p>Total Loans</p>
                <h2>{selectedEmployee.loans.length}</h2>
              </div>
            </section>
            <h3>Customers</h3>
            <CustomerGrid
              customers={selectedEmployee.customers}
              onOpen={openCustomer}
              image={image}
            />
            <h3>Loans</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Principal</th>
                    <th>Total payable</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedEmployee.loans.map((l) => (
                    <tr key={l._id}>
                      <td>{l.customer?.name}</td>
                      <td>{money(l.principal)}</td>
                      <td>{money(l.totalPayable)}</td>
                      <td>{l.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <footer className="app-footer">
          <span className="footer-brand">
            <img src={logo} alt="" aria-hidden="true" />
            <span>SHUBH Micro Finance &amp; Enterprises</span>
          </span>
          <span className="footer-copyright">
            © {new Date().getFullYear()}–{new Date().getFullYear() + 5} All rights reserved.
          </span>
        </footer>
      </main>

      {owner && (
        <nav className="mobile-bottom-nav" aria-label="Owner navigation">
          {nav.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`mobile-nav-item ${page === n.id ? "active" : ""}`}
              onClick={() => go(n.id)}
              aria-current={page === n.id ? "page" : undefined}
            >
              <n.icon size={21} />
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

function PageSkeleton({ kind = "cards" }) {
  if (kind === "dashboard") {
    return (
      <div className="page-skeleton" aria-label="Loading dashboard" role="status">
        <div className="skeleton-block skeleton-welcome" />
        <div className="skeleton-stat-grid">
          {Array.from({ length: 4 }, (_, i) => <div className="skeleton-block skeleton-stat" key={i} />)}
        </div>
        <div className="skeleton-block skeleton-panel" />
      </div>
    );
  }

  if (kind === "details") {
    return (
      <div className="page-skeleton" aria-label="Loading details" role="status">
        <div className="skeleton-block skeleton-profile" />
        <div className="skeleton-stat-grid three-skeleton">
          {Array.from({ length: 3 }, (_, i) => <div className="skeleton-block skeleton-stat" key={i} />)}
        </div>
        <div className="skeleton-block skeleton-panel skeleton-panel-tall" />
      </div>
    );
  }

  if (kind === "table") {
    return (
      <div className="page-skeleton skeleton-table-wrap" aria-label="Loading records" role="status">
        <div className="skeleton-block skeleton-toolbar" />
        {Array.from({ length: 7 }, (_, i) => <div className="skeleton-block skeleton-row" key={i} />)}
      </div>
    );
  }

  return (
    <div className="page-skeleton skeleton-card-grid" aria-label="Loading records" role="status">
      {Array.from({ length: 6 }, (_, i) => <div className="skeleton-block skeleton-card" key={i} />)}
    </div>
  );
}

function AuthImage({ filename, size = 42 }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let objectUrl;

    api
      .get(`/files/${encodeURIComponent(filename)}`, {
        responseType: "blob",
      })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data);
        setSrc(objectUrl);
      })
      .catch((err) => {
        console.error("Could not load image:", err);
      });

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filename]);

  return src ? (
    <img
      className="avatar"
      style={{ width: size, height: size }}
      src={src}
      alt="Uploaded document"
    />
  ) : (
    <div className="avatar placeholder" style={{ width: size, height: size }}>
      <UserRound />
    </div>
  );
}

function AuthFileLink({ filename }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl;

    api
      .get(`/files/${encodeURIComponent(filename)}`, {
        responseType: "blob",
      })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      })
      .catch((err) => {
        console.error("Could not load document:", err);
        setFailed(true);
      });

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filename]);

  if (failed) return <small>Could not load file</small>;
  if (!url) return <small>Loading file...</small>;

  return (
    <a href={url} target="_blank" rel="noreferrer">
      View file
    </a>
  );
}

function UploadField({ name, label }) {
  return (
    <label>
      {label}
      <span className="file-input">
        <Upload size={16} />
        <input name={name} type="file" accept="image/*" />
      </span>
    </label>
  );
}
function Empty({ text }) {
  return (
    <div className="empty">
      <Users size={28} />
      <p>{text}</p>
    </div>
  );
}

function CustomerGrid({ customers, onOpen, image, owner = false, onDelete }) {
  return customers.length ? (
    <div className="customer-grid">
      {customers.map((c) => (
        <div className="customer-card-wrap" key={c._id}>
          <div className="customer-card">
            <button
              type="button"
              className="customer-card-content"
              onClick={() => onOpen(c._id)}
            >
              {image(c.documents?.photo, 48)}

              <div className="card-main">
                <b>{c.name}</b>
                <small>{c.phone}</small>
                <small>
                  {c.employee?.name
                    ? `Employee: ${c.employee.name}`
                    : "Your customer"}
                </small>
              </div>

              <Eye size={17} className="view-icon" />
            </button>

            {owner && (
              <div className="customer-card-footer">
                <button
                  type="button"
                  className="delete-customer-button"
                  onClick={() => onDelete(c)}
                >
                  <Trash2 size={15} />
                  Delete Customer
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  ) : (
    <Empty text="No customers found yet." />
  );
}

function PaymentTable({ payments }) {
  return payments.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Customer</th>
            <th>Payment date</th>
            <th>Amount</th>
            <th>Received by</th>
            <th>Method</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p._id}>
              <td>{p.customer?.name || "—"}</td>
              <td>{date(p.paidAt)}</td>
              <td>{money(p.amount)}</td>
              <td>{p.employee?.name || "—"}</td>
              <td>
                <span className="status">Cash</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty text="No payments recorded yet." />
  );
}
function CustomerDetails({ data, image, recordPayment, owner, go }) {
  const { customer, loans, payments, totalReceived, outstanding } = data;
  const [loanId, setLoanId] = useState(loans[0]?._id || "");
  const [expanded, setExpanded] = useState(true);
  const loan = loans.find((l) => l._id === loanId);

  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (!isPrinting) return;

    const handleAfterPrint = () => {
      setIsPrinting(false);
    };

    window.addEventListener("afterprint", handleAfterPrint);

    const timer = window.setTimeout(() => {
      window.print();
    }, 100);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [isPrinting]);

  if (isPrinting) {
    return <CustomerStatementPrint data={data} loan={loan} />;
  }

  const doc = (label, filename) => (
    <div className="doc-item">
      <span>{label}</span>
      {filename ? (
        <AuthFileLink filename={filename} />
      ) : (
        <small className="muted">Not uploaded</small>
      )}
    </div>
  );

  return (
    <>
      <button
        type="button"
        className="text-button back-link"
        onClick={() => go(owner ? "customers" : "dashboard")}
      >
        <ArrowLeft size={16} /> Back to customers
      </button>

      <section className="panel">
        <div className="profile-header">
          {image(customer.documents?.photo, 68)}
          <div>
            <h2>{customer.name}</h2>
            <p className="muted">
              {customer.phone} · {customer.address}
            </p>
            <p className="muted">
              Added by {customer.employee?.name || "Employee"}
            </p>
          </div>

          <div className="statement-actions no-print">
            <button
              type="button"
              className="primary"
              onClick={() => setIsPrinting(true)}
            >
              Print / Save as PDF
            </button>
          </div>
        </div>
        <div className="stats-grid three">
          <div className="stat-card">
            <p>Total payable</p>
            <h2>{money(loans.reduce((s, l) => s + l.totalPayable, 0))}</h2>
          </div>
          <div className="stat-card">
            <p>Total received</p>
            <h2>{money(totalReceived)}</h2>
          </div>
          <div className="stat-card">
            <p>Outstanding</p>
            <h2>{money(outstanding)}</h2>
          </div>
        </div>
        <h3>Customer documents</h3>

        <div className="docs-grid">
          {doc("Customer photo", customer.documents?.photo)}
          {doc("Aadhaar", customer.documents?.aadhaarPhoto)}
          {doc("PAN", customer.documents?.panPhoto)}
          {doc("Passbook", customer.documents?.passbookPhoto)}
        </div>

        <h3>Guarantor details</h3>
        <p>
          <b>{customer.guarantor?.name}</b> · {customer.guarantor?.phone}
        </p>
        <p className="muted">{customer.guarantor?.address}</p>
        <div className="docs-grid">
          {doc(
            "Guarantor Aadhaar",
            customer.guarantor?.documents?.aadhaarPhoto,
          )}
          {doc("Guarantor PAN", customer.guarantor?.documents?.panPhoto)}
          {doc("Guarantor photo", customer.guarantor?.documents?.photo)}
          {doc(
            "Guarantor passbook",
            customer.guarantor?.documents?.passbookPhoto,
          )}
        </div>
        <h3>Loans & installments</h3>
        {loans.length > 0 && (
          <label>
            Select loan
            <select value={loanId} onChange={(e) => setLoanId(e.target.value)}>
              {loans.map((l) => (
                <option value={l._id} key={l._id}>
                  {money(l.principal)} principal · {l.frequency}
                </option>
              ))}
            </select>
          </label>
        )}
        {loan ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Due date</th>
                  <th>Installment</th>
                  <th>Paid</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loan.installments.map((i) => (
                  <tr key={i._id}>
                    <td>{i.number}</td>
                    <td>{date(i.dueDate)}</td>
                    <td>{money(i.amount)}</td>
                    <td>{money(i.paidAmount)}</td>
                    <td>{money(Math.max(0, i.amount - i.paidAmount))}</td>
                    <td>
                      <span
                        className={`status ${i.status === "Paid" ? "paid" : new Date(i.dueDate) < new Date() && i.paidAmount < i.amount ? "overdue" : ""}`}
                      >
                        {i.paidAmount >= i.amount
                          ? "Paid"
                          : new Date(i.dueDate) < new Date()
                            ? "Overdue"
                            : "Pending"}
                      </span>
                    </td>
                    <td>
                      {i.paidAmount < i.amount && (
                        <button
                          className="small-button"
                          onClick={() => recordPayment(loan, i)}
                        >
                          {owner ? "Receive cash" : "Record cash"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="No loan found." />
        )}
        <h3>Payment history</h3>
        <PaymentTable payments={payments} />
      </section>
    </>
  );
}
export default App;
