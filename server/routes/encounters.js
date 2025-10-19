const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Get encounters with filtering
router.get('/', async (req, res) => {
    try {
        const {
            program,
            type,
            status,
            patientId,
            page = 1,
            limit = 50
        } = req.query;

        const where = {
            practiceId: req.user.practiceId
        };

        if (program) where.program = program;
        if (type) where.type = type;
        if (status) where.status = status;
        if (patientId) where.patientId = patientId;

        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [encounters, total] = await Promise.all([
            prisma.encounter.findMany({
                where,
                include: {
                    patient: true,
                    coordinator: true,
                    carePlans: true,
                    progressNotes: true,
                    consents: true,
                    requests: true
                },
                skip,
                take: parseInt(limit),
                orderBy: { date: 'desc' }
            }),
            prisma.encounter.count({ where })
        ]);

        res.json({
            encounters,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Get encounters error:', error);
        res.status(500).json({ error: 'Failed to fetch encounters' });
    }
});

// Create encounter
router.post('/', async (req, res) => {
    try {
        const { patientId, program, type } = req.body;

        if (!patientId || !program || !type) {
            return res.status(400).json({ error: 'Patient ID, program, and type are required' });
        }

        // Verify patient belongs to practice
        const patient = await prisma.patient.findFirst({
            where: {
                id: patientId,
                practiceId: req.user.practiceId
            }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const encounter = await prisma.encounter.create({
            data: {
                patientId,
                practiceId: req.user.practiceId,
                coordinatorId: req.user.id,
                program,
                type,
                status: 'SCHEDULED'
            },
            include: {
                patient: true,
                coordinator: true
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_ENCOUNTER',
                resource: 'ENCOUNTER',
                resourceId: encounter.id,
                details: { patientId, program, type },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(encounter);
    } catch (error) {
        console.error('Create encounter error:', error);
        res.status(500).json({ error: 'Failed to create encounter' });
    }
});

// Update encounter questionnaire
router.put('/:id/questionnaire', async (req, res) => {
    try {
        const { questionnaireData } = req.body;

        const encounter = await prisma.encounter.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        const updatedEncounter = await prisma.encounter.update({
            where: { id: req.params.id },
            data: {
                questionnaireData: questionnaireData || {}
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPDATE_QUESTIONNAIRE',
                resource: 'ENCOUNTER',
                resourceId: encounter.id,
                details: { questionnaireData },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(updatedEncounter);
    } catch (error) {
        console.error('Update questionnaire error:', error);
        res.status(500).json({ error: 'Failed to update questionnaire' });
    }
});

// Create consent
router.post('/:id/consent', async (req, res) => {
    try {
        const { program, text, given } = req.body;

        const encounter = await prisma.encounter.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            },
            include: { patient: true }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        const consent = await prisma.consent.create({
            data: {
                patientId: encounter.patientId,
                encounterId: encounter.id,
                program,
                text,
                given: given || false,
                timestamp: given ? new Date() : null,
                ipAddress: req.ip,
                userId: req.user.id
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_CONSENT',
                resource: 'CONSENT',
                resourceId: consent.id,
                details: { program, given },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(consent);
    } catch (error) {
        console.error('Create consent error:', error);
        res.status(500).json({ error: 'Failed to create consent' });
    }
});

// Create patient request
router.post('/:id/requests', async (req, res) => {
    try {
        const { type, payload } = req.body;

        const encounter = await prisma.encounter.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            },
            include: { patient: true }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        const request = await prisma.request.create({
            data: {
                patientId: encounter.patientId,
                encounterId: encounter.id,
                type,
                payload: payload || {}
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_REQUEST',
                resource: 'REQUEST',
                resourceId: request.id,
                details: { type, payload },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(request);
    } catch (error) {
        console.error('Create request error:', error);
        res.status(500).json({ error: 'Failed to create request' });
    }
});

// Get call queue
router.get('/queue', async (req, res) => {
    try {
        const { program, priority } = req.query;

        // Build queue query - prioritize by enrollment first, then monthly due, then AWV due
        const queueQuery = {
            practiceId: req.user.practiceId,
            status: 'SCHEDULED'
        };

        if (program) {
            queueQuery.program = program;
        }

        const encounters = await prisma.encounter.findMany({
            where: queueQuery,
            include: {
                patient: {
                    include: { conditions: true }
                },
                coordinator: true
            },
            orderBy: [
                { type: 'asc' }, // ENROLLMENT first
                { date: 'asc' }
            ]
        });

        // Filter by eligibility if needed
        let filteredEncounters = encounters;
        if (program) {
            filteredEncounters = encounters.filter(encounter => {
                switch (program.toUpperCase()) {
                    case 'CCM':
                        return encounter.patient.ccmEligible;
                    case 'PCM':
                        return encounter.patient.pcmEligible;
                    case 'APCM':
                        return encounter.patient.apcmEligible;
                    case 'AWV':
                        return encounter.patient.awvEligible;
                    default:
                        return true;
                }
            });
        }

        res.json(filteredEncounters);
    } catch (error) {
        console.error('Get call queue error:', error);
        res.status(500).json({ error: 'Failed to fetch call queue' });
    }
});

module.exports = router;
