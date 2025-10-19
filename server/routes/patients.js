const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const XLSX = require('xlsx');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');
const { Queue } = require('bullmq');
const Redis = require('redis');

const router = express.Router();
const prisma = new PrismaClient();

// Redis connection for job queue
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const patientImportQueue = new Queue('patient-import', { connection: redis });

// Multer configuration for file uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'text/csv',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Only CSV and Excel files are allowed'), false);
        }
    }
});

// Get patients with filtering
router.get('/', async (req, res) => {
    try {
        const {
            program,
            status,
            eligible,
            page = 1,
            limit = 50,
            search
        } = req.query;

        const where = {
            practiceId: req.user.practiceId
        };

        // Filter by program eligibility
        if (program && eligible === 'true') {
            switch (program.toUpperCase()) {
                case 'CCM':
                    where.ccmEligible = true;
                    break;
                case 'PCM':
                    where.pcmEligible = true;
                    break;
                case 'APCM':
                    where.apcmEligible = true;
                    break;
                case 'AWV':
                    where.awvEligible = true;
                    break;
            }
        }

        // Filter by status
        if (status) {
            where.status = status;
        }

        // Search by name
        if (search) {
            where.OR = [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } }
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [patients, total] = await Promise.all([
            prisma.patient.findMany({
                where,
                include: {
                    conditions: true,
                    encounters: {
                        orderBy: { date: 'desc' },
                        take: 1
                    },
                    timeLogs: {
                        orderBy: { month: 'desc' },
                        take: 1
                    }
                },
                skip,
                take: parseInt(limit),
                orderBy: { lastName: 'asc' }
            }),
            prisma.patient.count({ where })
        ]);

        res.json({
            patients,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Get patients error:', error);
        res.status(500).json({ error: 'Failed to fetch patients' });
    }
});

// Get single patient
router.get('/:id', async (req, res) => {
    try {
        const patient = await prisma.patient.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            },
            include: {
                conditions: true,
                encounters: {
                    include: {
                        carePlans: true,
                        progressNotes: true,
                        consents: true,
                        requests: true
                    },
                    orderBy: { date: 'desc' }
                },
                timeLogs: {
                    orderBy: { month: 'desc' }
                },
                consents: {
                    orderBy: { createdAt: 'desc' }
                },
                requests: {
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        res.json(patient);
    } catch (error) {
        console.error('Get patient error:', error);
        res.status(500).json({ error: 'Failed to fetch patient' });
    }
});

// Upload patients from CSV/Excel
router.post('/import', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Add job to queue for processing
        const job = await patientImportQueue.add('import-patients', {
            fileBuffer: req.file.buffer,
            fileName: req.file.originalname,
            practiceId: req.user.practiceId,
            uploadedBy: req.user.id,
            mimeType: req.file.mimetype
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'PATIENT_IMPORT',
                resource: 'PATIENT',
                details: {
                    fileName: req.file.originalname,
                    jobId: job.id
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            message: 'File uploaded successfully',
            jobId: job.id
        });
    } catch (error) {
        console.error('Patient import error:', error);
        res.status(500).json({ error: 'Failed to upload file' });
    }
});

// Get import job status
router.get('/import/status/:jobId', async (req, res) => {
    try {
        const job = await patientImportQueue.getJob(req.params.jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        const state = await job.getState();
        const progress = job.progress;

        res.json({
            id: job.id,
            state,
            progress,
            data: job.data,
            result: job.returnvalue,
            error: job.failedReason
        });
    } catch (error) {
        console.error('Get job status error:', error);
        res.status(500).json({ error: 'Failed to get job status' });
    }
});

// Run eligibility check for patient
router.post('/:id/eligibility/run', async (req, res) => {
    try {
        const patient = await prisma.patient.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        // Run eligibility logic
        const eligibility = await checkEligibility(patient);

        // Update patient eligibility
        await prisma.patient.update({
            where: { id: patient.id },
            data: {
                ccmEligible: eligibility.ccm,
                pcmEligible: eligibility.pcm,
                apcmEligible: eligibility.apcm,
                awvEligible: eligibility.awv
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'ELIGIBILITY_CHECK',
                resource: 'PATIENT',
                resourceId: patient.id,
                details: eligibility,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ eligibility });
    } catch (error) {
        console.error('Eligibility check error:', error);
        res.status(500).json({ error: 'Failed to check eligibility' });
    }
});

// Update patient
router.put('/:id', async (req, res) => {
    try {
        const patient = await prisma.patient.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const updatedPatient = await prisma.patient.update({
            where: { id: req.params.id },
            data: {
                ...req.body,
                updatedAt: new Date()
            },
            include: {
                conditions: true
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPDATE_PATIENT',
                resource: 'PATIENT',
                resourceId: patient.id,
                details: req.body,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(updatedPatient);
    } catch (error) {
        console.error('Update patient error:', error);
        res.status(500).json({ error: 'Failed to update patient' });
    }
});

// Delete patient
router.delete('/:id', requireRole(['SUPER_ADMIN', 'PROVIDER']), async (req, res) => {
    try {
        const patient = await prisma.patient.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        await prisma.patient.delete({
            where: { id: req.params.id }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'DELETE_PATIENT',
                resource: 'PATIENT',
                resourceId: patient.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'Patient deleted successfully' });
    } catch (error) {
        console.error('Delete patient error:', error);
        res.status(500).json({ error: 'Failed to delete patient' });
    }
});

// Eligibility check function
async function checkEligibility(patient) {
    const chronicConditions = Array.isArray(patient.chronicConditions)
        ? patient.chronicConditions
        : JSON.parse(patient.chronicConditions || '[]');

    const lastVisit = patient.lastVisitDate;
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

    // CCM Eligibility: ≥2 chronic conditions + visit in last 12 months
    const ccmEligible = chronicConditions.length >= 2 &&
        lastVisit &&
        new Date(lastVisit) >= twelveMonthsAgo;

    // PCM Eligibility: ≥1 serious/complex chronic condition + visit in last 12 months
    const seriousConditions = chronicConditions.filter(condition =>
        condition.seriousnessLevel === 'serious' ||
        condition.seriousnessLevel === 'complex'
    );
    const pcmEligible = seriousConditions.length >= 1 &&
        lastVisit &&
        new Date(lastVisit) >= twelveMonthsAgo;

    // APCM Eligibility: QMB status + visit in last 12 months
    const apcmEligible = patient.qmbFlag &&
        lastVisit &&
        new Date(lastVisit) >= twelveMonthsAgo;

    // AWV Eligibility: Age 65+ or Medicare eligible
    const age = new Date().getFullYear() - new Date(patient.dateOfBirth).getFullYear();
    const awvEligible = age >= 65 || patient.payer === 'Medicare';

    return {
        ccm: ccmEligible,
        pcm: pcmEligible,
        apcm: apcmEligible,
        awv: awvEligible,
        details: {
            chronicConditionsCount: chronicConditions.length,
            seriousConditionsCount: seriousConditions.length,
            lastVisitDate: lastVisit,
            age,
            qmbFlag: patient.qmbFlag
        }
    };
}

module.exports = router;
