import React, { useState, useEffect } from "react";
import { api } from "../lib/api";
import toast from "react-hot-toast";
import {
  Phone,
  PhoneOff,
  Clock,
  User,
  Calendar,
  AlertCircle,
  CheckCircle,
  Play,
  Pause,
  Square,
} from "lucide-react";

interface Encounter {
  id: string;
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    dateOfBirth: string;
  };
  program: string;
  type: string;
  status: string;
  date: string;
  coordinator: {
    name: string;
  };
}

interface CallState {
  isConnected: boolean;
  isConnecting: boolean;
  duration: number;
  startTime?: Date;
}

export function CallQueue() {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProgram, setSelectedProgram] = useState("");
  const [callState, setCallState] = useState<CallState>({
    isConnected: false,
    isConnecting: false,
    duration: 0,
  });
  const [currentEncounter, setCurrentEncounter] = useState<Encounter | null>(
    null
  );
  const [twilioToken, setTwilioToken] = useState<string | null>(null);

  useEffect(() => {
    fetchCallQueue();
  }, [selectedProgram]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (callState.isConnected && callState.startTime) {
      interval = setInterval(() => {
        setCallState((prev) => ({
          ...prev,
          duration: Math.floor(
            (new Date().getTime() - prev.startTime!.getTime()) / 1000
          ),
        }));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [callState.isConnected, callState.startTime]);

  const fetchCallQueue = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedProgram) params.append("program", selectedProgram);

      const response = await api.get(`/encounters/queue?${params.toString()}`);
      setEncounters(response.data || []);
    } catch (error) {
      console.error("Failed to fetch call queue:", error);
      toast.error("Failed to fetch call queue");
    } finally {
      setLoading(false);
    }
  };

  const startCall = async (encounter: Encounter) => {
    try {
      setCallState({ isConnected: false, isConnecting: true, duration: 0 });
      setCurrentEncounter(encounter);

      // Get Twilio token
      const tokenResponse = await api.post("/twilio/token", {
        patientId: encounter.patient.id,
      });

      setTwilioToken(tokenResponse.data.token);

      // Start call session
      const callResponse = await api.post("/twilio/call/start", {
        patientId: encounter.patient.id,
        encounterId: encounter.id,
      });

      // Simulate call connection (in real app, this would be handled by Twilio SDK)
      setTimeout(() => {
        setCallState({
          isConnected: true,
          isConnecting: false,
          duration: 0,
          startTime: new Date(),
        });
        toast.success("Call connected!");
      }, 2000);
    } catch (error: any) {
      console.error("Failed to start call:", error);
      toast.error(error.response?.data?.error || "Failed to start call");
      setCallState({ isConnected: false, isConnecting: false, duration: 0 });
      setCurrentEncounter(null);
    }
  };

  const endCall = async () => {
    try {
      if (!currentEncounter) return;

      await api.post("/twilio/call/end", {
        callId: "current-call-id", // This would be the actual call ID
        duration: callState.duration,
        outcome: "completed",
      });

      setCallState({ isConnected: false, isConnecting: false, duration: 0 });
      setCurrentEncounter(null);
      setTwilioToken(null);

      toast.success("Call ended successfully!");
      fetchCallQueue(); // Refresh the queue
    } catch (error: any) {
      console.error("Failed to end call:", error);
      toast.error("Failed to end call");
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  const getPriorityColor = (type: string) => {
    switch (type) {
      case "ENROLLMENT":
        return "bg-red-100 text-red-800";
      case "MONTHLY":
        return "bg-yellow-100 text-yellow-800";
      case "AWV":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "SCHEDULED":
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case "IN_PROGRESS":
        return <Play className="h-4 w-4 text-blue-500" />;
      case "COMPLETED":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "CANCELLED":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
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
      {/* Header */}
      <div className="sm:flex sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Call Queue</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your patient calls and encounters
          </p>
        </div>
        <div className="mt-4 sm:mt-0">
          <select
            value={selectedProgram}
            onChange={(e) => setSelectedProgram(e.target.value)}
            className="input"
          >
            <option value="">All Programs</option>
            <option value="CCM">CCM</option>
            <option value="PCM">PCM</option>
            <option value="APCM">APCM</option>
            <option value="AWV">AWV</option>
          </select>
        </div>
      </div>

      {/* Call Controls */}
      {currentEncounter && (
        <div className="card bg-primary-50 border-primary-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex-shrink-0">
                <div className="h-12 w-12 rounded-full bg-primary-100 flex items-center justify-center">
                  <User className="h-6 w-6 text-primary-600" />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-medium text-gray-900">
                  {currentEncounter.patient.firstName}{" "}
                  {currentEncounter.patient.lastName}
                </h3>
                <p className="text-sm text-gray-500">
                  {currentEncounter.program} - {currentEncounter.type}
                </p>
                <p className="text-sm text-gray-500">
                  {currentEncounter.patient.phone}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              {callState.isConnected && (
                <div className="text-right">
                  <div className="text-2xl font-mono font-bold text-primary-600">
                    {formatDuration(callState.duration)}
                  </div>
                  <div className="text-sm text-gray-500">Call Duration</div>
                </div>
              )}
              <div className="flex space-x-2">
                {!callState.isConnected && !callState.isConnecting && (
                  <button
                    onClick={() => startCall(currentEncounter)}
                    className="btn btn-success"
                  >
                    <Phone className="h-4 w-4 mr-2" />
                    Start Call
                  </button>
                )}
                {callState.isConnecting && (
                  <button disabled className="btn btn-secondary">
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Connecting...
                  </button>
                )}
                {callState.isConnected && (
                  <button onClick={endCall} className="btn btn-danger">
                    <PhoneOff className="h-4 w-4 mr-2" />
                    End Call
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Call Queue */}
      <div className="card">
        <div className="px-4 py-5 sm:p-6">
          <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
            Call Queue ({encounters.length} patients)
          </h3>
          <div className="space-y-3">
            {encounters.map((encounter) => (
              <div
                key={encounter.id}
                className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                <div className="flex items-center space-x-4">
                  <div className="flex-shrink-0">
                    {getStatusIcon(encounter.status)}
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-900">
                      {encounter.patient.firstName} {encounter.patient.lastName}
                    </h4>
                    <p className="text-sm text-gray-500">
                      {encounter.patient.phone} • {encounter.coordinator.name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-3">
                  <span className={`badge ${getPriorityColor(encounter.type)}`}>
                    {encounter.type}
                  </span>
                  <span className="badge badge-info">{encounter.program}</span>
                  <button
                    onClick={() => startCall(encounter)}
                    disabled={callState.isConnected || callState.isConnecting}
                    className="btn btn-primary btn-sm"
                  >
                    <Phone className="h-4 w-4 mr-1" />
                    Call
                  </button>
                </div>
              </div>
            ))}
            {encounters.length === 0 && (
              <div className="text-center py-8">
                <Phone className="mx-auto h-12 w-12 text-gray-400" />
                <h3 className="mt-2 text-sm font-medium text-gray-900">
                  No calls in queue
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  All patients have been contacted or no patients are eligible.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
