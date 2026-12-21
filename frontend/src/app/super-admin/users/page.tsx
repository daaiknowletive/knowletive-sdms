
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  StudentHoldManagementSection,
  StudentHoldModal,
  type StudentHoldRecord,
  type StudentHoldStatusEntry,
} from "@/components/super-admin/StudentHoldControls";

type Role = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
};

type User = {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_verified: boolean;
  role: string;
  permissions?: string[];
  last_login_at?: string | null;
  created_at?: string;
};

type UserResponse = {
  items: User[];
  total: number;
  offset: number;
  limit: number;
};

type BatchAccessItem = {
  id: string;
  user_id: string;
  batch_id: string;
  batch_name: string;
  batch_code: string;
  batch_is_active: boolean;
  is_active: boolean;
  granted_at?: string | null;
  revoked_at?: string | null;
};

type AvailableBatch = {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
};

type BatchAccessResponse = {
  items: BatchAccessItem[];
  total: number;
  available_batches: AvailableBatch[];
};

const PAGE_SIZE = 10;

const initialForm = {
  email: "",
  full_name: "",
  password: "",
  role_code: "",
};

export default function UserManagementPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [changingRole, setChangingRole] = useState<User | null>(null);
  const [batchAccessUser, setBatchAccessUser] = useState<User | null>(null);
  const [batchAccessItems, setBatchAccessItems] = useState<BatchAccessItem[]>([]);
  const [availableBatches, setAvailableBatches] = useState<AvailableBatch[]>([]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [batchAccessLoading, setBatchAccessLoading] = useState(false);
  const [batchAccessSaving, setBatchAccessSaving] = useState(false);

  const [form, setForm] = useState(initialForm);
  const [editForm, setEditForm] = useState({
    email: "",
    full_name: "",
    password: "",
  });
  const [selectedRole, setSelectedRole] = useState("");
  const [statusMap, setStatusMap] = useState<Record<string, StudentHoldStatusEntry>>({});
  const [holds, setHolds] = useState<StudentHoldRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ON_HOLD" | "INACTIVE">("ALL");
  const [holdModalUserId, setHoldModalUserId] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  const loadRoles = useCallback(async () => {
    const response = await fetch("/api/admin/users/roles", {
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Unable to load roles.");
    }

    const roleList: Role[] = Array.isArray(data) ? data : data.items || [];
    setRoles(roleList);
  }, []);

  const loadHoldData = useCallback(async () => {
    try {
      const [mapRes, listRes] = await Promise.all([
        fetch("/api/student-holds/admin/users-status-map", { cache: "no-store" }),
        fetch("/api/student-holds/admin/list", { cache: "no-store" }),
      ]);
      if (mapRes.ok) {
        const mapData = await mapRes.json();
        setStatusMap(mapData || {});
      }
      if (listRes.ok) {
        const listData = await listRes.json();
        setHolds(Array.isArray(listData) ? listData : []);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(PAGE_SIZE),
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(`/api/admin/users?${params}`, {
        cache: "no-store",
      });

      const data: UserResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as unknown as { detail?: string }).detail ||
            "Unable to load users."
        );
      }

      setUsers(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [offset, search]);

  useEffect(() => {
    loadRoles().catch((err) => {
      setError(err instanceof Error ? err.message : "Unable to load roles.");
    });
    void loadHoldData();
  }, [loadRoles, loadHoldData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 300);

    return () => clearTimeout(timer);
  }, [loadUsers]);

  function showMessage(message: string) {
    setSuccess(message);
    setError("");
    window.setTimeout(() => setSuccess(""), 3500);
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to create user.");
      }

      setShowCreate(false);
      setForm(initialForm);
      setOffset(0);
      showMessage("User created successfully.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create user.");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(user: User) {
    setEditingUser(user);
    setEditForm({
      email: user.email,
      full_name: user.full_name,
      password: "",
    });
    setError("");
  }

  async function updateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;

    setSaving(true);
    setError("");

    try {
      const payload: Record<string, string> = {
        email: editForm.email,
        full_name: editForm.full_name,
      };

      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }

      const response = await fetch(
        `/api/admin/users/${editingUser.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update user.");
      }

      setEditingUser(null);
      showMessage("User details updated successfully.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update user.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(user: User) {
    const action = user.is_active ? "deactivate" : "activate";

    if (!window.confirm(`Are you sure you want to ${action} this account?`)) {
      return;
    }

    setError("");

    try {
      const response = await fetch(
        `/api/admin/users/${user.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: !user.is_active }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Unable to ${action} user.`);
      }

      showMessage(`User ${action}d successfully.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${action} user.`);
    }
  }

  function openRoleChange(user: User) {
    setChangingRole(user);
    setSelectedRole(user.role);
    setError("");
  }

  async function updateRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changingRole || !selectedRole) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/users/${changingRole.id}/role`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role_code: selectedRole }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to change role.");
      }

      setChangingRole(null);
      showMessage("User role updated successfully.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change role.");
    } finally {
      setSaving(false);
    }
  }

  async function loadBatchAccess(user: User) {
    setBatchAccessLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/faculty/${user.id}/batch-access`,
        { cache: "no-store" }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load batch access.");
      }

      const result = data as BatchAccessResponse;
      setBatchAccessItems(result.items || []);
      setAvailableBatches(result.available_batches || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load batch access.");
    } finally {
      setBatchAccessLoading(false);
    }
  }

  function openBatchAccess(user: User) {
    setBatchAccessUser(user);
    setBatchAccessItems([]);
    setAvailableBatches([]);
    setSelectedBatchIds([]);
    setError("");
    void loadBatchAccess(user);
  }

  async function grantBatchAccess() {
    if (!batchAccessUser || selectedBatchIds.length === 0) return;

    setBatchAccessSaving(true);
    setError("");

    try {
      const results = await Promise.all(
        selectedBatchIds.map(async (batchId) => {
          const response = await fetch(
            `/api/admin/faculty/${batchAccessUser.id}/batch-access/${batchId}`,
            { method: "POST" }
          );
          const data = await response.json().catch(() => ({}));

          return {
            batchId,
            ok: response.ok,
            message: data.detail || "Unable to grant access.",
          };
        })
      );

      const succeeded = results.filter((result) => result.ok).length;
      const failed = results.filter((result) => !result.ok);

      setSelectedBatchIds([]);
      await loadBatchAccess(batchAccessUser);

      if (failed.length > 0) {
        setError(
          `${succeeded} batch(es) granted. ${failed.length} could not be granted: ${failed
            .map((item) => item.message)
            .join("; ")}`
        );
      } else {
        showMessage(`Access granted to ${succeeded} batch(es) successfully.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to grant batch access.");
    } finally {
      setBatchAccessSaving(false);
    }
  }

  function toggleBatchSelection(batchId: string) {
    setSelectedBatchIds((current) =>
      current.includes(batchId)
        ? current.filter((id) => id !== batchId)
        : [...current, batchId]
    );
  }

  async function revokeBatchAccess(batchId: string, batchName: string) {
    if (!batchAccessUser) return;

    if (!window.confirm(`Revoke access to ${batchName} for ${batchAccessUser.full_name}?`)) {
      return;
    }

    setBatchAccessSaving(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/faculty/${batchAccessUser.id}/batch-access/${batchId}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to revoke batch access.");
      }

      showMessage(`Access to ${batchName} revoked successfully.`);
      await loadBatchAccess(batchAccessUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to revoke batch access.");
    } finally {
      setBatchAccessSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const buttonClass =
    "rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Knowletive SDMS
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              User Management
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage user accounts, roles and account status.
            </p>
          </div>

          <Link
            href="/super-admin/dashboard"
            className={`${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total user accounts</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{total}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Active on this page</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {users.filter((user) => user.is_active).length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Available roles</p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {roles.length}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">All Users</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search and manage registered accounts.
              </p>
            </div>

            <button
              onClick={() => {
                setForm(initialForm);
                setError("");
                setShowCreate(true);
              }}
              className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
            >
              + Create User
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
              placeholder="Search by name or email..."
              className={`${inputClass} mt-0 sm:max-w-md`}
            />

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["ALL", "All Users"],
                  ["ACTIVE", "Active"],
                  ["ON_HOLD", "On Hold"],
                  ["INACTIVE", "Inactive"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === key
                      ? key === "ON_HOLD"
                        ? "bg-amber-500 text-white shadow-sm"
                        : key === "INACTIVE"
                          ? "bg-red-600 text-white shadow-sm"
                          : "bg-blue-600 text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Verification</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users
                    .filter((user) => {
                      const holdInfo = statusMap[user.id];
                      const isOnHold =
                        user.role === "STUDENT" && Boolean(holdInfo?.is_on_hold);
                      if (statusFilter === "ON_HOLD") return isOnHold;
                      if (statusFilter === "ACTIVE") {
                        return user.is_active && !isOnHold;
                      }
                      if (statusFilter === "INACTIVE") return !user.is_active;
                      return true;
                    })
                    .map((user) => {
                    const holdInfo = statusMap[user.id];
                    const isOnHold =
                      user.role === "STUDENT" && Boolean(holdInfo?.is_on_hold);

                    return (
                    <tr key={user.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {user.full_name}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {user.email}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                          {user.role}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            !user.is_active
                              ? "bg-red-50 text-red-700"
                              : isOnHold
                                ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {!user.is_active
                            ? "Inactive"
                            : isOnHold
                              ? "On Hold"
                              : "Active"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-medium text-slate-600">
                          {user.is_verified ? "Verified" : "Not verified"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openEdit(user)}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => openRoleChange(user)}
                            className="rounded-md border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                          >
                            Role
                          </button>

                          {user.role === "COLLEGE_FACULTY" && (
                            <button
                              onClick={() => openBatchAccess(user)}
                              disabled={!user.is_active}
                              className="rounded-md border border-violet-200 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Batch Access
                            </button>
                          )}

                          {user.role === "STUDENT" && (
                            <button
                              type="button"
                              onClick={() => setHoldModalUserId(user.id)}
                              className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                                isOnHold
                                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  : "border-amber-200 text-amber-700 hover:bg-amber-50"
                              }`}
                            >
                              {isOnHold ? "Manage Hold" : "On Hold"}
                            </button>
                          )}

                          <button
                            onClick={() => toggleStatus(user)}
                            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                              user.is_active
                                ? "border-red-200 text-red-700 hover:bg-red-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {user.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              Page {currentPage} of {totalPages} · {total} users
            </p>

            <div className="flex gap-2">
              <button
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-100`}
              >
                Previous
              </button>

              <button
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-100`}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <form
            onSubmit={createUser}
            className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Create User</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-2xl text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <label className="block text-sm font-semibold text-slate-700">
              Full name
              <input
                required
                minLength={2}
                maxLength={150}
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className={inputClass}
                placeholder="Enter full name"
              />
            </label>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Email address
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
                placeholder="user@example.com"
              />
            </label>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Temporary password
              <input
                required
                type="password"
                minLength={12}
                maxLength={128}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={inputClass}
                placeholder="Minimum 12 characters"
              />
            </label>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Assign role
              <select
                required
                value={form.role_code}
                onChange={(e) => setForm({ ...form, role_code: e.target.value })}
                className={inputClass}
              >
                <option value="">Select a role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.code}>
                    {role.name} ({role.code})
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className={`${buttonClass} border border-slate-300 text-slate-700`}
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
              >
                {saving ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <form
            onSubmit={updateUser}
            className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 className="mb-5 text-xl font-bold text-slate-900">
              Edit User Details
            </h2>

            <label className="block text-sm font-semibold text-slate-700">
              Full name
              <input
                required
                minLength={2}
                maxLength={150}
                value={editForm.full_name}
                onChange={(e) =>
                  setEditForm({ ...editForm, full_name: e.target.value })
                }
                className={inputClass}
              />
            </label>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Email address
              <input
                required
                type="email"
                value={editForm.email}
                onChange={(e) =>
                  setEditForm({ ...editForm, email: e.target.value })
                }
                className={inputClass}
              />
            </label>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              New password (optional)
              <input
                type="password"
                minLength={12}
                maxLength={128}
                value={editForm.password}
                onChange={(e) =>
                  setEditForm({ ...editForm, password: e.target.value })
                }
                className={inputClass}
                placeholder="Leave blank to keep current password"
              />
            </label>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className={`${buttonClass} border border-slate-300 text-slate-700`}
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className={`${buttonClass} bg-blue-600 text-white`}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {changingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={updateRole}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-xl font-bold text-slate-900">Change User Role</h2>
            <p className="mt-2 text-sm text-slate-500">
              Updating role for {changingRole.full_name}
            </p>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Select role
              <select
                required
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className={inputClass}
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.code}>
                    {role.name} ({role.code})
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setChangingRole(null)}
                className={`${buttonClass} border border-slate-300 text-slate-700`}
              >
                Cancel
              </button>
              <button
                disabled={saving || selectedRole === changingRole.role}
                className={`${buttonClass} bg-blue-600 text-white`}
              >
                {saving ? "Updating..." : "Update Role"}
              </button>
            </div>
          </form>
        </div>
      )}

      {batchAccessUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <section className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">College Faculty Batch Access</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Manage the batches visible to {batchAccessUser.full_name}.
                </p>
                <p className="mt-1 text-xs text-slate-500">{batchAccessUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setBatchAccessUser(null)}
                className="text-2xl text-slate-400 hover:text-slate-700"
                aria-label="Close batch access dialog"
              >
                ×
              </button>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <h3 className="font-semibold text-slate-800">Grant access to batches</h3>
                <button
                  type="button"
                  onClick={() => {
                    const grantable = availableBatches.filter(
                      (batch) => !batchAccessItems.some(
                        (item) => item.batch_id === batch.id && item.is_active && !item.revoked_at
                      )
                    );
                    const allIds = grantable.map((batch) => batch.id);
                    setSelectedBatchIds((current) =>
                      current.length === allIds.length ? [] : allIds
                    );
                  }}
                  disabled={batchAccessLoading || batchAccessSaving}
                  className="text-sm font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                >
                  {selectedBatchIds.length > 0 &&
                  selectedBatchIds.length === availableBatches.filter(
                    (batch) => !batchAccessItems.some(
                      (item) => item.batch_id === batch.id && item.is_active && !item.revoked_at
                    )
                  ).length
                    ? "Clear selection"
                    : "Select all available"}
                </button>
              </div>

              {batchAccessLoading ? (
                <p className="mt-3 text-sm text-slate-500">Loading available batches...</p>
              ) : (
                <div className="mt-3 max-h-52 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                  {availableBatches.filter(
                    (batch) => !batchAccessItems.some(
                      (item) => item.batch_id === batch.id && item.is_active && !item.revoked_at
                    )
                  ).length === 0 ? (
                    <p className="text-sm text-slate-500">
                      All active batches are already assigned.
                    </p>
                  ) : (
                    availableBatches
                      .filter((batch) => !batchAccessItems.some(
                        (item) => item.batch_id === batch.id && item.is_active && !item.revoked_at
                      ))
                      .map((batch) => (
                        <label
                          key={batch.id}
                          className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={selectedBatchIds.includes(batch.id)}
                            onChange={() => toggleBatchSelection(batch.id)}
                            disabled={batchAccessSaving}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-slate-800">
                            <span className="font-medium">{batch.name}</span>
                            <span className="ml-2 text-xs text-slate-500">{batch.code}</span>
                          </span>
                        </label>
                      ))
                  )}
                </div>
              )}

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  {selectedBatchIds.length} batch(es) selected. Only active batches are listed.
                </p>
                <button
                  type="button"
                  onClick={grantBatchAccess}
                  disabled={selectedBatchIds.length === 0 || batchAccessSaving || batchAccessLoading}
                  className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
                >
                  {batchAccessSaving ? "Granting..." : `Grant Access (${selectedBatchIds.length})`}
                </button>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-800">Batch access history</h3>
                <span className="text-xs text-slate-500">
                  {batchAccessItems.filter((item) => item.is_active && !item.revoked_at).length} active
                </span>
              </div>

              {batchAccessLoading ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading batch access...</p>
              ) : batchAccessItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No batch access has been assigned to this account.
                </p>
              ) : (
                <div className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                  <div className="divide-y divide-slate-100">
                    {batchAccessItems.map((item) => {
                      const active = item.is_active && !item.revoked_at;
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800">{item.batch_name}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {item.batch_code}
                              {!item.batch_is_active ? " · Batch inactive" : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {active ? "Active" : "Revoked"}
                            </span>
                            {active && (
                              <button
                                type="button"
                                onClick={() => revokeBatchAccess(item.batch_id, item.batch_name)}
                                disabled={batchAccessSaving}
                                className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setBatchAccessUser(null)}
                className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-100`}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ON HOLD MANAGEMENT & HISTORY SECTION */}
      <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
        <StudentHoldManagementSection
          holds={holds}
          onManage={(uid) => setHoldModalUserId(uid)}
        />
      </div>

      {/* ON HOLD CONFIRMATION & RESOLUTION MODAL */}
      {holdModalUserId && (
        <StudentHoldModal
          userId={holdModalUserId}
          onClose={() => setHoldModalUserId(null)}
          onChanged={(msg) => {
            setHoldModalUserId(null);
            showMessage(msg);
            void loadUsers();
            void loadHoldData();
          }}
        />
      )}
    </main>
  );
}
