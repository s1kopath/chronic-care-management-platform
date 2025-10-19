import React, { useState, useEffect } from "react";
import { api } from "../lib/api";
import { Download, TrendingUp, DollarSign } from "lucide-react";

interface BillingSummary {
  month: string;
  totalPatients: number;
  ccmPatients: number;
  pcmPatients: number;
  totalMinutes: number;
  billableMinutes: number;
  estimatedRevenue: {
    ccm: number;
    pcm: number;
  };
}

export function Billing() {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBillingSummary();
  }, []);

  const fetchBillingSummary = async () => {
    try {
      const response = await api.get("/billing/summary");
      setSummary(response.data);
    } catch (error) {
      console.error("Failed to fetch billing summary:", error);
    } finally {
      setLoading(false);
    }
  };

  const exportBilling = async (program: string) => {
    try {
      const response = await api.get(`/billing/export?program=${program}`, {
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `billing-export-${program}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Failed to export billing:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage billing exports and revenue tracking
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-primary-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Total Patients
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {summary.totalPatients}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <DollarSign className="h-8 w-8 text-green-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Estimated Revenue
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    $
                    {(
                      summary.estimatedRevenue.ccm +
                      summary.estimatedRevenue.pcm
                    ).toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-blue-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Billable Minutes
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {summary.billableMinutes}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-purple-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    CCM Patients
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {summary.ccmPatients}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="px-4 py-5 sm:p-6">
          <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
            Export Billing Data
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              onClick={() => exportBilling("CCM")}
              className="btn btn-primary"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CCM
            </button>
            <button
              onClick={() => exportBilling("PCM")}
              className="btn btn-primary"
            >
              <Download className="h-4 w-4 mr-2" />
              Export PCM
            </button>
            <button
              onClick={() => exportBilling("APCM")}
              className="btn btn-primary"
            >
              <Download className="h-4 w-4 mr-2" />
              Export APCM
            </button>
            <button
              onClick={() => exportBilling("ALL")}
              className="btn btn-secondary"
            >
              <Download className="h-4 w-4 mr-2" />
              Export All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
