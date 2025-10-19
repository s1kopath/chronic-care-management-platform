import React, { useState, useEffect } from "react";
import { api } from "../lib/api";
import { FileText, Phone, Calendar, User } from "lucide-react";

interface Encounter {
  id: string;
  patient: {
    firstName: string;
    lastName: string;
  };
  program: string;
  type: string;
  status: string;
  date: string;
  duration?: number;
  coordinator: {
    name: string;
  };
}

export function Encounters() {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEncounters();
  }, []);

  const fetchEncounters = async () => {
    try {
      const response = await api.get("/encounters");
      setEncounters(response.data.encounters || []);
    } catch (error) {
      console.error("Failed to fetch encounters:", error);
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
        <h1 className="text-2xl font-bold text-gray-900">Encounters</h1>
        <p className="mt-1 text-sm text-gray-500">
          View and manage patient encounters
        </p>
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Program</th>
                <th>Type</th>
                <th>Status</th>
                <th>Date</th>
                <th>Duration</th>
                <th>Coordinator</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {encounters.map((encounter) => (
                <tr key={encounter.id}>
                  <td>
                    {encounter.patient.firstName} {encounter.patient.lastName}
                  </td>
                  <td>
                    <span className="badge badge-info">
                      {encounter.program}
                    </span>
                  </td>
                  <td>{encounter.type}</td>
                  <td>
                    <span
                      className={`badge ${
                        encounter.status === "COMPLETED"
                          ? "badge-success"
                          : "badge-warning"
                      }`}
                    >
                      {encounter.status}
                    </span>
                  </td>
                  <td>{new Date(encounter.date).toLocaleDateString()}</td>
                  <td>
                    {encounter.duration ? `${encounter.duration}s` : "N/A"}
                  </td>
                  <td>{encounter.coordinator.name}</td>
                  <td>
                    <button className="text-primary-600 hover:text-primary-900">
                      <FileText className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
