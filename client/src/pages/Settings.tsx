import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Settings as SettingsIcon, Shield, Bell, Key } from "lucide-react";

export function Settings() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("profile");

  const tabs = [
    { id: "profile", name: "Profile", icon: SettingsIcon },
    { id: "security", name: "Security", icon: Shield },
    { id: "notifications", name: "Notifications", icon: Bell },
    { id: "api", name: "API Keys", icon: Key },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage your account settings and preferences
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Sidebar */}
        <div className="lg:col-span-1">
          <nav className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                    activeTab === tab.id
                      ? "bg-primary-100 text-primary-900"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon className="mr-3 h-5 w-5 flex-shrink-0" />
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content */}
        <div className="lg:col-span-3">
          <div className="card">
            <div className="px-4 py-5 sm:p-6">
              {activeTab === "profile" && (
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
                    Profile Information
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Name
                      </label>
                      <input
                        type="text"
                        defaultValue={user?.name}
                        className="input mt-1"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Email
                      </label>
                      <input
                        type="email"
                        defaultValue={user?.email}
                        className="input mt-1"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Role
                      </label>
                      <input
                        type="text"
                        defaultValue={user?.role?.replace("_", " ")}
                        disabled
                        className="input mt-1 bg-gray-50"
                      />
                    </div>
                    <button className="btn btn-primary">Save Changes</button>
                  </div>
                </div>
              )}

              {activeTab === "security" && (
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
                    Security Settings
                  </h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">
                          Two-Factor Authentication
                        </h4>
                        <p className="text-sm text-gray-500">
                          Add an extra layer of security to your account
                        </p>
                      </div>
                      <span
                        className={`badge ${
                          user?.mfaEnabled ? "badge-success" : "badge-warning"
                        }`}
                      >
                        {user?.mfaEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                    <button className="btn btn-secondary">
                      {user?.mfaEnabled ? "Disable" : "Enable"} MFA
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "notifications" && (
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
                    Notification Preferences
                  </h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">
                          Email Notifications
                        </h4>
                        <p className="text-sm text-gray-500">
                          Receive email updates about your practice
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        defaultChecked
                        className="rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">
                          Daily Reports
                        </h4>
                        <p className="text-sm text-gray-500">
                          Get daily summary reports via email
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        defaultChecked
                        className="rounded"
                      />
                    </div>
                    <button className="btn btn-primary">
                      Save Preferences
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "api" && (
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
                    API Keys
                  </h3>
                  <div className="space-y-4">
                    <p className="text-sm text-gray-500">
                      Manage your API keys for integrations and automation.
                    </p>
                    <button className="btn btn-primary">
                      Generate New API Key
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
