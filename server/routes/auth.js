const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Login
router.post('/login', async (req, res) => {
    try {
        const { email, password, mfaToken } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find user
        const user = await prisma.user.findUnique({
            where: { email },
            include: { practice: true }
        });

        if (!user || user.status !== 'ACTIVE') {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password
        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Check MFA if enabled
        if (user.mfaEnabled) {
            if (!mfaToken) {
                return res.status(200).json({
                    requiresMfa: true,
                    message: 'MFA token required'
                });
            }

            const verified = speakeasy.totp.verify({
                secret: user.mfaSecret,
                encoding: 'base32',
                token: mfaToken,
                window: 2
            });

            if (!verified) {
                return res.status(401).json({ error: 'Invalid MFA token' });
            }
        }

        // Update last login
        await prisma.user.update({
            where: { id: user.id },
            data: { lastLogin: new Date() }
        });

        // Generate JWT token
        const token = jwt.sign(
            {
                userId: user.id,
                email: user.email,
                role: user.role,
                practiceId: user.practiceId
            },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: user.id,
                action: 'LOGIN',
                resource: 'USER',
                resourceId: user.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                practice: user.practice,
                mfaEnabled: user.mfaEnabled
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Setup MFA
router.post('/setup-mfa', authenticateToken, async (req, res) => {
    try {
        const { password } = req.body;

        // Verify password
        const validPassword = await bcrypt.compare(password, req.user.passwordHash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid password' });
        }

        // Generate MFA secret
        const secret = speakeasy.generateSecret({
            name: `CCM Platform (${req.user.email})`,
            issuer: 'Chronic Care Management Platform'
        });

        // Generate QR code
        const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

        res.json({
            secret: secret.base32,
            qrCode: qrCodeUrl,
            manualEntryKey: secret.base32
        });
    } catch (error) {
        console.error('MFA setup error:', error);
        res.status(500).json({ error: 'MFA setup failed' });
    }
});

// Enable MFA
router.post('/enable-mfa', authenticateToken, async (req, res) => {
    try {
        const { secret, token } = req.body;

        // Verify token
        const verified = speakeasy.totp.verify({
            secret,
            encoding: 'base32',
            token,
            window: 2
        });

        if (!verified) {
            return res.status(400).json({ error: 'Invalid MFA token' });
        }

        // Enable MFA for user
        await prisma.user.update({
            where: { id: req.user.id },
            data: {
                mfaEnabled: true,
                mfaSecret: secret
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'ENABLE_MFA',
                resource: 'USER',
                resourceId: req.user.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'MFA enabled successfully' });
    } catch (error) {
        console.error('MFA enable error:', error);
        res.status(500).json({ error: 'Failed to enable MFA' });
    }
});

// Disable MFA
router.post('/disable-mfa', authenticateToken, async (req, res) => {
    try {
        const { password, token } = req.body;

        // Verify password
        const validPassword = await bcrypt.compare(password, req.user.passwordHash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid password' });
        }

        // Verify MFA token if MFA is enabled
        if (req.user.mfaEnabled) {
            const verified = speakeasy.totp.verify({
                secret: req.user.mfaSecret,
                encoding: 'base32',
                token,
                window: 2
            });

            if (!verified) {
                return res.status(400).json({ error: 'Invalid MFA token' });
            }
        }

        // Disable MFA
        await prisma.user.update({
            where: { id: req.user.id },
            data: {
                mfaEnabled: false,
                mfaSecret: null
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'DISABLE_MFA',
                resource: 'USER',
                resourceId: req.user.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'MFA disabled successfully' });
    } catch (error) {
        console.error('MFA disable error:', error);
        res.status(500).json({ error: 'Failed to disable MFA' });
    }
});

// Impersonate user (Super Admin only)
router.post('/impersonate', authenticateToken, requireSuperAdmin, async (req, res) => {
    try {
        const { userId } = req.body;

        const targetUser = await prisma.user.findUnique({
            where: { id: userId },
            include: { practice: true }
        });

        if (!targetUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Generate impersonation token
        const token = jwt.sign(
            {
                userId: targetUser.id,
                email: targetUser.email,
                role: targetUser.role,
                practiceId: targetUser.practiceId,
                impersonatedBy: req.user.id
            },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'IMPERSONATE',
                resource: 'USER',
                resourceId: targetUser.id,
                details: { impersonatedUser: targetUser.email },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            token,
            user: {
                id: targetUser.id,
                email: targetUser.email,
                name: targetUser.name,
                role: targetUser.role,
                practice: targetUser.practice
            }
        });
    } catch (error) {
        console.error('Impersonation error:', error);
        res.status(500).json({ error: 'Impersonation failed' });
    }
});

// Logout (client-side token removal, but we can log it)
router.post('/logout', authenticateToken, async (req, res) => {
    try {
        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'LOGOUT',
                resource: 'USER',
                resourceId: req.user.id,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Logout failed' });
    }
});

// Get current user
router.get('/me', authenticateToken, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            include: { practice: true }
        });

        res.json({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            practice: user.practice,
            mfaEnabled: user.mfaEnabled,
            lastLogin: user.lastLogin
        });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Failed to get user info' });
    }
});

module.exports = router;
