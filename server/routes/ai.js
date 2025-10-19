const express = require('express');
const OpenAI = require('openai');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Initialize OpenAI client
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

// Generate care plan
router.post('/care-plan/generate', async (req, res) => {
    try {
        const { encounterId } = req.body;

        if (!encounterId) {
            return res.status(400).json({ error: 'Encounter ID is required' });
        }

        // Get encounter with all related data
        const encounter = await prisma.encounter.findFirst({
            where: {
                id: encounterId,
                practiceId: req.user.practiceId
            },
            include: {
                patient: {
                    include: { conditions: true }
                },
                practice: {
                    include: { aiTemplates: true }
                }
            }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        // Get AI template for this program
        const template = await prisma.aiTemplate.findFirst({
            where: {
                practiceId: req.user.practiceId,
                type: 'care_plan',
                program: encounter.program
            }
        });

        if (!template) {
            return res.status(404).json({ error: 'AI template not found for this program' });
        }

        // Prepare context data
        const contextData = {
            patient: {
                name: `${encounter.patient.firstName} ${encounter.patient.lastName}`,
                age: new Date().getFullYear() - new Date(encounter.patient.dateOfBirth).getFullYear(),
                gender: encounter.patient.gender,
                chronicConditions: encounter.patient.conditions.map(c => c.name),
                medications: Array.isArray(encounter.patient.medications)
                    ? encounter.patient.medications
                    : JSON.parse(encounter.patient.medications || '[]'),
                allergies: Array.isArray(encounter.patient.allergies)
                    ? encounter.patient.allergies
                    : JSON.parse(encounter.patient.allergies || '[]'),
                lastVisitDate: encounter.patient.lastVisitDate
            },
            encounter: {
                program: encounter.program,
                type: encounter.type,
                date: encounter.date,
                transcript: encounter.transcript,
                questionnaireData: encounter.questionnaireData
            }
        };

        // Generate care plan using OpenAI
        const completion = await openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: `You are a healthcare AI assistant generating care plans for chronic care management. Use the provided template and patient data to create a comprehensive, personalized care plan.`
                },
                {
                    role: "user",
                    content: `Template: ${template.content}\n\nPatient Data: ${JSON.stringify(contextData, null, 2)}\n\nGenerate a detailed care plan based on this information.`
                }
            ],
            temperature: 0.3,
            max_tokens: 2000
        });

        const generatedContent = completion.choices[0].message.content;

        // Create care plan record
        const carePlan = await prisma.carePlan.create({
            data: {
                encounterId: encounterId,
                content: generatedContent,
                version: 1,
                finalizedBy: req.user.id
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'AI_CARE_PLAN_GENERATE',
                resource: 'CARE_PLAN',
                resourceId: carePlan.id,
                details: {
                    encounterId,
                    program: encounter.program,
                    templateId: template.id
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            carePlan,
            message: 'Care plan generated successfully'
        });
    } catch (error) {
        console.error('AI care plan generation error:', error);
        res.status(500).json({ error: 'Failed to generate care plan' });
    }
});

// Generate progress note
router.post('/progress-note/generate', async (req, res) => {
    try {
        const { encounterId } = req.body;

        if (!encounterId) {
            return res.status(400).json({ error: 'Encounter ID is required' });
        }

        // Get encounter with all related data
        const encounter = await prisma.encounter.findFirst({
            where: {
                id: encounterId,
                practiceId: req.user.practiceId
            },
            include: {
                patient: {
                    include: { conditions: true }
                },
                practice: {
                    include: { aiTemplates: true }
                }
            }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'Encounter not found' });
        }

        // Get AI template for progress notes
        const template = await prisma.aiTemplate.findFirst({
            where: {
                practiceId: req.user.practiceId,
                type: 'progress_note',
                program: encounter.program
            }
        });

        if (!template) {
            return res.status(404).json({ error: 'AI template not found for progress notes' });
        }

        // Prepare context data
        const contextData = {
            patient: {
                name: `${encounter.patient.firstName} ${encounter.patient.lastName}`,
                age: new Date().getFullYear() - new Date(encounter.patient.dateOfBirth).getFullYear(),
                gender: encounter.patient.gender,
                chronicConditions: encounter.patient.conditions.map(c => c.name),
                medications: Array.isArray(encounter.patient.medications)
                    ? encounter.patient.medications
                    : JSON.parse(encounter.patient.medications || '[]'),
                allergies: Array.isArray(encounter.patient.allergies)
                    ? encounter.patient.allergies
                    : JSON.parse(encounter.patient.allergies || '[]')
            },
            encounter: {
                program: encounter.program,
                type: encounter.type,
                date: encounter.date,
                duration: encounter.duration,
                transcript: encounter.transcript,
                questionnaireData: encounter.questionnaireData
            }
        };

        // Generate progress note using OpenAI
        const completion = await openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: `You are a healthcare AI assistant generating progress notes for chronic care management. Use the provided template and encounter data to create a professional, clinical progress note.`
                },
                {
                    role: "user",
                    content: `Template: ${template.content}\n\nEncounter Data: ${JSON.stringify(contextData, null, 2)}\n\nGenerate a detailed progress note based on this information.`
                }
            ],
            temperature: 0.3,
            max_tokens: 2000
        });

        const generatedContent = completion.choices[0].message.content;

        // Create progress note record
        const progressNote = await prisma.progressNote.create({
            data: {
                encounterId: encounterId,
                content: generatedContent,
                format: 'standard',
                finalizedBy: req.user.id
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'AI_PROGRESS_NOTE_GENERATE',
                resource: 'PROGRESS_NOTE',
                resourceId: progressNote.id,
                details: {
                    encounterId,
                    program: encounter.program,
                    templateId: template.id
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            progressNote,
            message: 'Progress note generated successfully'
        });
    } catch (error) {
        console.error('AI progress note generation error:', error);
        res.status(500).json({ error: 'Failed to generate progress note' });
    }
});

// Generate AWV note
router.post('/awv-note/generate', async (req, res) => {
    try {
        const { encounterId } = req.body;

        if (!encounterId) {
            return res.status(400).json({ error: 'Encounter ID is required' });
        }

        // Get encounter with all related data
        const encounter = await prisma.encounter.findFirst({
            where: {
                id: encounterId,
                practiceId: req.user.practiceId,
                program: 'AWV'
            },
            include: {
                patient: {
                    include: { conditions: true }
                },
                practice: {
                    include: { aiTemplates: true }
                }
            }
        });

        if (!encounter) {
            return res.status(404).json({ error: 'AWV encounter not found' });
        }

        // Get AI template for AWV
        const template = await prisma.aiTemplate.findFirst({
            where: {
                practiceId: req.user.practiceId,
                type: 'awv',
                program: 'AWV'
            }
        });

        if (!template) {
            return res.status(404).json({ error: 'AWV template not found' });
        }

        // Prepare context data
        const contextData = {
            patient: {
                name: `${encounter.patient.firstName} ${encounter.patient.lastName}`,
                age: new Date().getFullYear() - new Date(encounter.patient.dateOfBirth).getFullYear(),
                gender: encounter.patient.gender,
                payer: encounter.patient.payer,
                chronicConditions: encounter.patient.conditions.map(c => c.name),
                medications: Array.isArray(encounter.patient.medications)
                    ? encounter.patient.medications
                    : JSON.parse(encounter.patient.medications || '[]'),
                allergies: Array.isArray(encounter.patient.allergies)
                    ? encounter.patient.allergies
                    : JSON.parse(encounter.patient.allergies || '[]')
            },
            encounter: {
                date: encounter.date,
                duration: encounter.duration,
                transcript: encounter.transcript,
                questionnaireData: encounter.questionnaireData
            }
        };

        // Generate AWV note using OpenAI
        const completion = await openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: `You are a healthcare AI assistant generating Annual Wellness Visit notes. Use the provided template and patient data to create a comprehensive AWV note with preventive care recommendations.`
                },
                {
                    role: "user",
                    content: `Template: ${template.content}\n\nPatient Data: ${JSON.stringify(contextData, null, 2)}\n\nGenerate a detailed AWV note based on this information.`
                }
            ],
            temperature: 0.3,
            max_tokens: 2000
        });

        const generatedContent = completion.choices[0].message.content;

        // Create progress note record for AWV
        const progressNote = await prisma.progressNote.create({
            data: {
                encounterId: encounterId,
                content: generatedContent,
                format: 'awv',
                finalizedBy: req.user.id
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'AI_AWV_NOTE_GENERATE',
                resource: 'PROGRESS_NOTE',
                resourceId: progressNote.id,
                details: {
                    encounterId,
                    templateId: template.id
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            progressNote,
            message: 'AWV note generated successfully'
        });
    } catch (error) {
        console.error('AI AWV note generation error:', error);
        res.status(500).json({ error: 'Failed to generate AWV note' });
    }
});

// Update AI template
router.put('/templates/:id', requireRole(['SUPER_ADMIN', 'PROVIDER']), async (req, res) => {
    try {
        const { content, variables } = req.body;

        const template = await prisma.aiTemplate.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found' });
        }

        const updatedTemplate = await prisma.aiTemplate.update({
            where: { id: req.params.id },
            data: {
                content,
                variables: variables || template.variables,
                updatedAt: new Date()
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPDATE_AI_TEMPLATE',
                resource: 'AI_TEMPLATE',
                resourceId: template.id,
                details: { content, variables },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(updatedTemplate);
    } catch (error) {
        console.error('Update AI template error:', error);
        res.status(500).json({ error: 'Failed to update template' });
    }
});

// Get AI templates
router.get('/templates', async (req, res) => {
    try {
        const templates = await prisma.aiTemplate.findMany({
            where: {
                practiceId: req.user.practiceId
            },
            orderBy: [
                { type: 'asc' },
                { program: 'asc' }
            ]
        });

        res.json(templates);
    } catch (error) {
        console.error('Get AI templates error:', error);
        res.status(500).json({ error: 'Failed to get templates' });
    }
});

module.exports = router;
