import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { api } from "../lib/api";
import toast from "react-hot-toast";
import {
  Plus,
  Upload,
  Search,
  Filter,
  Download,
  Eye,
  Edit,
  Trash2,
  Phone,
  FileText,
} from "lucide-react";

interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phone: string;
  email?: string;
  ccmEligible: boolean;
  pcmEligible: boolean;
  apcmEligible: boolean;
  awvEligible: boolean;
  status: string;
  lastVisitDate?: string;
  chronicConditions: any[];
  createdAt: string;
}

export function Patients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProgram, setSelectedProgram] = useState("");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { register, handleSubmit, watch } = useForm();

  useEffect(() => {
    fetchPatients();
  }, [searchTerm, selectedProgram]);

  const fetchPatients = async () => {
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append("search", searchTerm);
      if (selectedProgram) params.append("program", selectedProgram);
      if (selectedProgram) params.append("eligible", "true");

      const response = await api.get(`/patients?${params.toString()}`);
      setPatients(response.data.patients || []);
    } catch (error) {
      console.error("Failed to fetch patients:", error);
      toast.error("Failed to fetch patients");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (data: any) => {
    const file = data.file[0];
    if (!file) {
      toast.error("Please select a file");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await api.post("/patients/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success("File uploaded successfully! Processing...");
      setShowUploadModal(false);

      // Poll for job status
      const jobId = response.data.jobId;
      pollJobStatus(jobId);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const pollJobStatus = async (jobId: string) => {
    try {
      const response = await api.get(`/patients/import/status/${jobId}`);
      const { state, progress, result, error } = response.data;

      if (state === "completed") {
        toast.success(
          `Import completed! ${result?.imported || 0} patients imported.`
        );
        fetchPatients();
      } else if (state === "failed") {
        toast.error(`Import failed: ${error}`);
      } else if (state === "active" || state === "waiting") {
        // Continue polling
        setTimeout(() => pollJobStatus(jobId), 2000);
      }
    } catch (error) {
      console.error("Failed to check job status:", error);
    }
  };

  const getEligibilityBadges = (patient: Patient) => {
    const badges = [];
    if (patient.ccmEligible)
      badges.push({ text: "CCM", color: "bg-blue-100 text-blue-800" });
    if (patient.pcmEligible)
      badges.push({ text: "PCM", color: "bg-green-100 text-green-800" });
    if (patient.apcmEligible)
      badges.push({ text: "APCM", color: "bg-purple-100 text-purple-800" });
    if (patient.awvEligible)
      badges.push({ text: "AWV", color: "bg-yellow-100 text-yellow-800" });
    return badges;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const calculateAge = (dateOfBirth: string) => {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }
    return age;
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
      {/* Header */}
      <div className="sm:flex sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Patients</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your patient roster and eligibility
          </p>
        </div>
        <div className="mt-4 sm:mt-0 sm:flex sm:space-x-3">
          <button
            onClick={() => setShowUploadModal(true)}
            className="btn btn-secondary"
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload Patients
          </button>
          <button className="btn btn-primary">
            <Plus className="h-4 w-4 mr-2" />
            Add Patient
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0 sm:space-x-4">
          <div className="flex-1 max-w-lg">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search patients..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input pl-10"
              />
            </div>
          </div>
          <div className="flex space-x-3">
            <select
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="input"
            >
              <option value="">All Programs</option>
              <option value="CCM">CCM Eligible</option>
              <option value="PCM">PCM Eligible</option>
              <option value="APCM">APCM Eligible</option>
              <option value="AWV">AWV Eligible</option>
            </select>
            <button className="btn btn-secondary">
              <Filter className="h-4 w-4 mr-2" />
              More Filters
            </button>
          </div>
        </div>
      </div>

      {/* Patients Table */}
      <div className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Age</th>
                <th>Phone</th>
                <th>Eligibility</th>
                <th>Last Visit</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">
                        {patient.firstName} {patient.lastName}
                      </div>
                      <div className="text-sm text-gray-500">
                        DOB: {formatDate(patient.dateOfBirth)}
                      </div>
                    </div>
                  </td>
                  <td>{calculateAge(patient.dateOfBirth)}</td>
                  <td>{patient.phone}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {getEligibilityBadges(patient).map((badge, index) => (
                        <span key={index} className={`badge ${badge.color}`}>
                          {badge.text}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {patient.lastVisitDate
                      ? formatDate(patient.lastVisitDate)
                      : "N/A"}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        patient.status === "active"
                          ? "badge-success"
                          : "badge-warning"
                      }`}
                    >
                      {patient.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex space-x-2">
                      <button className="text-primary-600 hover:text-primary-900">
                        <Eye className="h-4 w-4" />
                      </button>
                      <button className="text-green-600 hover:text-green-900">
                        <Phone className="h-4 w-4" />
                      </button>
                      <button className="text-blue-600 hover:text-blue-900">
                        <FileText className="h-4 w-4" />
                      </button>
                      <button className="text-gray-600 hover:text-gray-900">
                        <Edit className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Upload Patients
              </h3>
              <form onSubmit={handleSubmit(handleFileUpload)}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select CSV or Excel file
                  </label>
                  <input
                    {...register("file")}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="input"
                    required
                  />
                  <p className="mt-1 text-sm text-gray-500">
                    Supported formats: CSV, Excel (.xlsx, .xls)
                  </p>
                </div>
                <div className="flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="btn btn-secondary"
                    disabled={uploading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={uploading}
                  >
                    {uploading ? "Uploading..." : "Upload"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
