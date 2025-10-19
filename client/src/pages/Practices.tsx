import React, { useState, useEffect } from "react";
import { api } from "../lib/api";
import { Building2, Users, FileText } from "lucide-react";

interface Practice {
  id: string;
  name: string;
  npi?: string;
  timezone: string;
  callerId?: string;
  createdAt: string;
  _count: {
    patients: number;
    encounters: number;
  };
}

export function Practices() {
  const [practices, setPractices] = useState<Practice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPractices();
  }, []);

  const fetchPractices = async () => {
    try {
      const response = await api.get("/practices");
      setPractices(response.data || []);
    } catch (error) {
      console.error("Failed to fetch practices:", error);
    } finally {
      setLoading(false);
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
        <h1 className="text-2xl font-bold text-gray-900">Practices</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage healthcare practices and their settings
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {practices.map((practice) => (
          <div key={practice.id} className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Building2 className="h-8 w-8 text-primary-600" />
              </div>
              <div className="ml-4 flex-1">
                <h3 className="text-lg font-medium text-gray-900">
                  {practice.name}
                </h3>
                {practice.npi && (
                  <p className="text-sm text-gray-500">NPI: {practice.npi}</p>
                )}
                <p className="text-sm text-gray-500">
                  Timezone: {practice.timezone}
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="flex items-center">
                <Users className="h-4 w-4 text-gray-400 mr-2" />
                <span className="text-sm text-gray-600">
                  {practice._count.patients} patients
                </span>
              </div>
              <div className="flex items-center">
                <FileText className="h-4 w-4 text-gray-400 mr-2" />
                <span className="text-sm text-gray-600">
                  {practice._count.encounters} encounters
                </span>
              </div>
            </div>
            <div className="mt-4">
              <button className="btn btn-primary w-full">
                Manage Practice
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
