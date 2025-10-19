const express = require('express');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { requireSuperAdmin, requireProvider } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Get users for practice
router.get('/', async (req, res) => {
    try {
        const { role, status } = req.query;

        const where = {
            practiceId: req.user.practiceId
        };

        if (role) where.role = role;
        if (status) where.status = status;

        const users = await prisma.user.findMany({
            where,
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                status: true,
                mfaEnabled: true,
                lastLogin: true,
                createdAt: true
            },
            orderBy: { name: 'asc' }
        });

        res.json(users);
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// Get single user
router.get('/:id', async (req, res) => {
    try {
        const user = await prisma.user.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                status: true,
                mfaEnabled: true,
                lastLogin: true,
                createdAt: true,
                updatedAt: true
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json(user);
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Failed to fetch user' });
    }
});

// Create user (Super Admin or Provider only)
router.post('/', requireProvider, async (req, res) => {
    try {
        const { name, email, role, password } = req.body;

        if (!name || !email || !role || !password) {
            return res.status(400).json({ error: 'Name, email, role, and password are required' });
        }

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            return res.status(400).json({ error: 'User with this email already exists' });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        const user = await prisma.user.create({
            data: {
                name,
                email,
                role,
                practiceId: req.user.practiceId,
                passwordHash
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                status: true,
                mfaEnabled: true,
                createdAt: true
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CREATE_USER',
                resource: 'USER',
                resourceId: user.id,
                details: { name, email, role },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(user);
    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({ error: 'Failed to create user' });
    }
});

// Update user
router.put('/:id', async (req, res) => {
    try {
        const { name, email, role, status } = req.body;

        const user = await prisma.user.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.id !== user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Check if email is being changed and if it's already taken
        if (email && email !== user.email) {
            const existingUser = await prisma.user.findUnique({
                where: { email }
            });

            if (existingUser) {
                return res.status(400).json({ error: 'Email already in use' });
            }
        }

        const updatedUser = await prisma.user.update({
            where: { id: req.params.id },
            data: {
                ...(name && { name }),
                ...(email && { email }),
                ...(role && { role }),
                ...(status && { status }),
                updatedAt: new Date()
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                status: true,
                mfaEnabled: true,
                lastLogin: true,
                updatedAt: true
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'UPDATE_USER',
                resource: 'USER',
                resourceId: user.id,
                details: { name, email, role, status },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json(updatedUser);
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Failed to update user' });
    }
});

// Change password
router.put('/:id/password', async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required' });
        }

        const user = await prisma.user.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.id !== user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Verify current password
        const validPassword = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!validPassword) {
            return res.status(400).json({ error: 'Current password is incorrect' });
        }

        // Hash new password
        const passwordHash = await bcrypt.hash(newPassword, 12);

        await prisma.user.update({
            where: { id: req.params.id },
            data: { passwordHash }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'CHANGE_PASSWORD',
                resource: 'USER',
                resourceId: user.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'Password changed successfully' });
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ error: 'Failed to change password' });
    }
});

// Delete user (Super Admin only)
router.delete('/:id', requireSuperAdmin, async (req, res) => {
    try {
        const user = await prisma.user.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Prevent deleting yourself
        if (user.id === req.user.id) {
            return res.status(400).json({ error: 'Cannot delete your own account' });
        }

        await prisma.user.delete({
            where: { id: req.params.id }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'DELETE_USER',
                resource: 'USER',
                resourceId: user.id,
                details: { deletedUser: user.email },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

// Get user activity/audit logs
router.get('/:id/activity', async (req, res) => {
    try {
        const { page = 1, limit = 50 } = req.query;

        const user = await prisma.user.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check permissions
        if (req.user.role !== 'SUPER_ADMIN' && req.user.id !== user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [logs, total] = await Promise.all([
            prisma.auditLog.findMany({
                where: { userId: user.id },
                skip,
                take: parseInt(limit),
                orderBy: { createdAt: 'desc' }
            }),
            prisma.auditLog.count({ where: { userId: user.id } })
        ]);

        res.json({
            logs,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Get user activity error:', error);
        res.status(500).json({ error: 'Failed to fetch user activity' });
    }
});

module.exports = router;
