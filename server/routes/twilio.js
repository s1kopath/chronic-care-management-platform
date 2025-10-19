const express = require('express');
const twilio = require('twilio');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Initialize Twilio client
const twilioClient = twilio(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_AUTH_TOKEN
);

// Generate Twilio capability token for in-browser calling
router.post('/token', async (req, res) => {
    try {
        const { patientId } = req.body;

        if (!patientId) {
            return res.status(400).json({ error: 'Patient ID is required' });
        }

        // Get patient and practice info
        const patient = await prisma.patient.findFirst({
            where: {
                id: patientId,
                practiceId: req.user.practiceId
            },
            include: { practice: true }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        // Create capability token
        const capability = twilio.jwt.ClientCapability({
            accountSid: process.env.TWILIO_ACCOUNT_SID,
            authToken: process.env.TWILIO_AUTH_TOKEN
        });

        // Add outgoing voice capability
        capability.addScope(
            new twilio.jwt.ClientCapability.OutgoingClientScope({
                applicationSid: process.env.TWILIO_TWIML_APP_SID
            })
        );

        // Add incoming voice capability
        capability.addScope(
            new twilio.jwt.ClientCapability.IncomingClientScope(req.user.id)
        );

        const token = capability.toJwt();

        res.json({
            token,
            callerId: patient.practice.callerId || process.env.TWILIO_PHONE_NUMBER,
            patientPhone: patient.phone
        });
    } catch (error) {
        console.error('Twilio token error:', error);
        res.status(500).json({ error: 'Failed to generate token' });
    }
});

// Start a call
router.post('/call/start', async (req, res) => {
    try {
        const { patientId, encounterId } = req.body;

        if (!patientId || !encounterId) {
            return res.status(400).json({ error: 'Patient ID and Encounter ID are required' });
        }

        // Get patient info
        const patient = await prisma.patient.findFirst({
            where: {
                id: patientId,
                practiceId: req.user.practiceId
            },
            include: { practice: true }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        // Get encounter
        const encounter = await prisma.encounter.findFirst({
            where: {
                id: encounterId,
                patientId: patientId,
                practiceId: req.user.practiceId
            }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        // Update encounter status
        await prisma.encounter.update({
            where: { id: encounterId },
            data: {
                status: 'IN_PROGRESS',
                callStartTime: new Date()
            }
        });

        // Create call record
        const call = await prisma.call.create({
            data: {
                encounterId: encounterId,
                startTime: new Date(),
                outcome: 'initiated'
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CALL_START',
                resource: 'CALL',
                resourceId: call.id,
                details: {
                    patientId,
                    encounterId,
                    patientPhone: patient.phone
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            callId: call.id,
            message: 'Call started successfully'
        });
    } catch (error) {
        console.error('Start call error:', error);
        res.status(500).json({ error: 'Failed to start call' });
    }
});

// End a call
router.post('/call/end', async (req, res) => {
    try {
        const { callId, duration, outcome, transcript } = req.body;

        if (!callId) {
            return res.status(400).json({ error: 'Call ID is required' });
        }

        // Get call record
        const call = await prisma.call.findUnique({
            where: { id: callId },
            include: {
                encounter: {
                    include: { patient: true }
                }
            }
        });

        if (!call) {
            return res.status(404).json({ error: 'Call not found' });
        }

        // Update call record
        const updatedCall = await prisma.call.update({
            where: { id: callId },
            data: {
                endTime: new Date(),
                duration: duration || Math.floor((new Date() - call.startTime) / 1000),
                outcome: outcome || 'completed',
                transcript: transcript
            }
        });

        // Update encounter
        await prisma.encounter.update({
            where: { id: call.encounterId },
            data: {
                status: 'COMPLETED',
                callEndTime: new Date(),
                duration: updatedCall.duration,
                transcript: transcript,
                outcome: outcome
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CALL_END',
                resource: 'CALL',
                resourceId: callId,
                details: {
                    duration: updatedCall.duration,
                    outcome: outcome,
                    hasTranscript: !!transcript
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            message: 'Call ended successfully',
            call: updatedCall
        });
    } catch (error) {
        console.error('End call error:', error);
        res.status(500).json({ error: 'Failed to end call' });
    }
});

// Twilio webhook for call status updates
router.post('/webhooks/voice', async (req, res) => {
    try {
        const { CallSid, CallStatus, RecordingUrl, Duration } = req.body;

        // Find call by Twilio CallSid (we'll need to store this)
        // For now, we'll log the webhook data
        console.log('Twilio Voice Webhook:', {
            CallSid,
            CallStatus,
            RecordingUrl,
            Duration
        });

        // Update call record if we have the CallSid stored
        if (CallSid && CallStatus === 'completed') {
            // This would need to be implemented based on how you store Twilio CallSid
            // await prisma.call.update({
            //   where: { twilioCallSid: CallSid },
            //   data: {
            //     recordingUrl: RecordingUrl,
            //     duration: parseInt(Duration)
            //   }
            // });
        }

        res.status(200).send('OK');
    } catch (error) {
        console.error('Twilio webhook error:', error);
        res.status(500).send('Error');
    }
});

// Twilio webhook for transcription
router.post('/webhooks/transcript', async (req, res) => {
    try {
        const { CallSid, TranscriptionText, TranscriptionStatus } = req.body;

        console.log('Twilio Transcript Webhook:', {
            CallSid,
            TranscriptionText,
            TranscriptionStatus
        });

        // Update call record with transcript
        if (CallSid && TranscriptionStatus === 'completed' && TranscriptionText) {
            // This would need to be implemented based on how you store Twilio CallSid
            // await prisma.call.update({
            //   where: { twilioCallSid: CallSid },
            //   data: {
            //     transcript: TranscriptionText
            //   }
            // });
        }

        res.status(200).send('OK');
    } catch (error) {
        console.error('Twilio transcript webhook error:', error);
        res.status(500).send('Error');
    }
});

// Get call recordings
router.get('/recordings/:callId', async (req, res) => {
    try {
        const call = await prisma.call.findUnique({
            where: { id: req.params.callId },
            include: {
                encounter: {
                    include: { patient: true }
                }
            }
        });

        if (!call) {
            return res.status(404).json({ error: 'Call not found' });
        }

        // Check if user has access to this call
        if (call.encounter.patient.practiceId !== req.user.practiceId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json({
            callId: call.id,
            recordingUrl: call.recordingUrl,
            transcript: call.transcript,
            duration: call.duration,
            startTime: call.startTime,
            endTime: call.endTime,
            outcome: call.outcome
        });
    } catch (error) {
        console.error('Get recording error:', error);
        res.status(500).json({ error: 'Failed to get recording' });
    }
});

// Generate TwiML for outbound calls
router.post('/twiml', async (req, res) => {
    try {
        const { patientId, encounterId } = req.body;

        const twiml = new twilio.twiml.VoiceResponse();

        // Say greeting
        twiml.say('Hello, this is a call from your healthcare provider regarding your chronic care management program.');

        // Record the call
        twiml.record({
            recordingStatusCallback: `${process.env.BASE_URL}/api/twilio/webhooks/recording`,
            recordingStatusCallbackEvent: ['completed'],
            transcribe: true,
            transcribeCallback: `${process.env.BASE_URL}/api/twilio/webhooks/transcript`
        });

        // Say goodbye
        twiml.say('Thank you for your time. Have a great day!');
        twiml.hangup();

        res.type('text/xml');
        res.send(twiml.toString());
    } catch (error) {
        console.error('TwiML generation error:', error);
        res.status(500).send('Error generating TwiML');
    }
});

module.exports = router;
