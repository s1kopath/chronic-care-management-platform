const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { requireSuperAdmin, requireProvider } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Get all practices (Super Admin only)
router.get('/', requireSuperAdmin, async (req, res) => {
    try {
        const practices = await prisma.practice.findMany({
            include: {
                users: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true,
                        status: true
                    }
                },
                _count: {
                    select: {
                        patients: true,
                        encounters: true
                    }
                }
            },
            orderBy: { name: 'asc' }
        });

        res.json(practices);
    } catch (error) {
        console.error('Get practices error:', error);
        res.status(500).json({ error: 'Failed to fetch practices' });
    }
});

// Get single practice
router.get('/:id', async (req, res) => {
    try {
        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id },
            include: {
                users: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true,
                        status: true,
                        lastLogin: true
                    }
                },
                pdfAssets: true,
                aiTemplates: true,
                dailyReportConfig: true
            }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check access permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.practiceId !== practice.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json(practice);
    } catch (error) {
        console.error('Get practice error:', error);
        res.status(500).json({ error: 'Failed to fetch practice' });
    }
});

// Create practice (Super Admin only)
router.post('/', requireSuperAdmin, async (req, res) => {
    try {
        const { name, npi, timezone, callerId, settings } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Practice name is required' });
        }

        const practice = await prisma.practice.create({
            data: {
                name,
                npi,
                timezone: timezone || 'America/New_York',
                callerId,
                settings: settings || {}
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_PRACTICE',
                resource: 'PRACTICE',
                resourceId: practice.id,
                details: { name, npi, timezone, callerId },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(practice);
    } catch (error) {
        console.error('Create practice error:', error);
        res.status(500).json({ error: 'Failed to create practice' });
    }
});

// Update practice
router.put('/:id', requireProvider, async (req, res) => {
    try {
        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check access permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.practiceId !== practice.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const updatedPractice = await prisma.practice.update({
            where: { id: req.params.id },
            data: {
                ...req.body,
                updatedAt: new Date()
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPDATE_PRACTICE',
                resource: 'PRACTICE',
                resourceId: practice.id,
                details: req.body,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(updatedPractice);
    } catch (error) {
        console.error('Update practice error:', error);
        res.status(500).json({ error: 'Failed to update practice' });
    }
});

// Create user for practice
router.post('/:id/users', requireSuperAdmin, async (req, res) => {
    try {
        const { name, email, role, password } = req.body;

        if (!name || !email || !role || !password) {
            return res.status(400).json({ error: 'Name, email, role, and password are required' });
        }

        // Check if practice exists
        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            return res.status(400).json({ error: 'User with this email already exists' });
        }

        // Hash password
        const bcrypt = require('bcryptjs');
        const passwordHash = await bcrypt.hash(password, 12);

        const user = await prisma.user.create({
            data: {
                name,
                email,
                role,
                practiceId: req.params.id,
                passwordHash
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_USER',
                resource: 'USER',
                resourceId: user.id,
                details: { name, email, role, practiceId: req.params.id },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            practiceId: user.practiceId
        });
    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({ error: 'Failed to create user' });
    }
});

// Upload PDF assets
router.post('/:id/assets', requireProvider, async (req, res) => {
    try {
        const { name, type, s3Key, s3Url } = req.body;

        if (!name || !type || !s3Key || !s3Url) {
            return res.status(400).json({ error: 'Name, type, s3Key, and s3Url are required' });
        }

        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check access permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.practiceId !== practice.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const asset = await prisma.pdfAsset.create({
            data: {
                practiceId: req.params.id,
                name,
                type,
                s3Key,
                s3Url
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPLOAD_PDF_ASSET',
                resource: 'PDF_ASSET',
                resourceId: asset.id,
                details: { name, type, s3Key },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(asset);
    } catch (error) {
        console.error('Upload PDF asset error:', error);
        res.status(500).json({ error: 'Failed to upload PDF asset' });
    }
});

// Create AI template
router.post('/:id/ai-templates', requireProvider, async (req, res) => {
    try {
        const { name, type, program, content, variables } = req.body;

        if (!name || !type || !content) {
            return res.status(400).json({ error: 'Name, type, and content are required' });
        }

        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check access permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.practiceId !== practice.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const template = await prisma.aiTemplate.create({
            data: {
                practiceId: req.params.id,
                name,
                type,
                program,
                content,
                variables: variables || []
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_AI_TEMPLATE',
                resource: 'AI_TEMPLATE',
                resourceId: template.id,
                details: { name, type, program },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(template);
    } catch (error) {
        console.error('Create AI template error:', error);
        res.status(500).json({ error: 'Failed to create AI template' });
    }
});

// Configure daily reports
router.post('/:id/daily-report-config', requireProvider, async (req, res) => {
    try {
        const { time, recipients, encryptionPassphrase, enabled } = req.body;

        const practice = await prisma.practice.findUnique({
            where: { id: req.params.id }
        });

        if (!practice) {
            return res.status(404).json({ error: 'Practice not found' });
        }

        // Check access permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.practiceId !== practice.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const config = await prisma.dailyReportConfig.create({
            data: {
                practiceId: req.params.id,
                time: time || '19:00',
                recipients: recipients || [],
                encryptionPassphrase,
                enabled: enabled !== false
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CONFIGURE_DAILY_REPORTS',
                resource: 'DAILY_REPORT_CONFIG',
                resourceId: config.id,
                details: { time, recipients, enabled },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(config);
    } catch (error) {
        console.error('Configure daily reports error:', error);
        res.status(500).json({ error: 'Failed to configure daily reports' });
    }
});

module.exports = router;
