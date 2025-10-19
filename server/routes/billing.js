const express = require('express');
const XLSX = require('xlsx');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Get billing export
router.get('/export', async (req, res) => {
    try {
        const { program, date, month } = req.query;

        if (!program || !month) {
            return res.status(400).json({ error: 'Program and month are required' });
        }

        // Get time logs for the specified month
        const timeLogs = await prisma.timeLog.findMany({
            where: {
                practiceId: req.user.practiceId,
                month // YYYY-MM format
            },
            include: {
                patient: true,
                coordinator: true
            }
        });

        // Filter by program if specified
        let filteredLogs = timeLogs;
        if (program !== 'ALL') {
            // This would need to be enhanced to filter by actual program
            // For now, we'll assume all logs are CCM/PCM
            filteredLogs = timeLogs;
        }

        // Generate billing data
        const billingData = filteredLogs.map(log => {
            const minutes = log.minutes;
            let cptCodes = [];
            let units = 0;

            // CCM billing logic
            if (program === 'CCM' || program === 'ALL') {
                if (minutes >= 40) {
                    cptCodes.push('99490'); // First 20 minutes
                    units = 1;

                    // Additional 20-minute increments
                    const additionalMinutes = minutes - 40;
                    const additionalUnits = Math.floor(additionalMinutes / 20);
                    if (additionalUnits > 0) {
                        cptCodes.push('99439'); // Each additional 20 minutes
                        units += additionalUnits;
                    }
                }
            }

            // PCM billing logic
            if (program === 'PCM' || program === 'ALL') {
                if (minutes >= 30) {
                    cptCodes.push('99426'); // First 30 minutes
                    units = 1;

                    // Additional 30-minute increments
                    const additionalMinutes = minutes - 30;
                    const additionalUnits = Math.floor(additionalMinutes / 30);
                    if (additionalUnits > 0) {
                        cptCodes.push('99427'); // Each additional 30 minutes
                        units += additionalUnits;
                    }
                }
            }

            return {
                'Patient Name': `${log.patient.firstName} ${log.patient.lastName}`,
                'DOB': log.patient.dateOfBirth.toISOString().split('T')[0],
                'Program': program,
                'CPT Codes': cptCodes.join(', '),
                'Units': units,
                'Minutes This Month': minutes,
                'ICD-10 Codes': log.patient.chronicConditions ?
                    JSON.parse(log.patient.chronicConditions).map(c => c.icd10).join(', ') : '',
                'Service Date': date || new Date().toISOString().split('T')[0],
                'Coordinator': log.coordinator.name,
                'Billable': minutes >= (program === 'CCM' ? 40 : 30)
            };
        });

        // Filter out non-billable entries if requested
        const billableData = billingData.filter(entry => entry.Billable);

        // Create Excel workbook
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(billableData);
        XLSX.utils.book_append_sheet(wb, ws, 'Billing Export');

        // Generate Excel buffer
        const excelBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        // Set response headers
        const filename = `billing-export-${program}-${month}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'BILLING_EXPORT',
                resource: 'BILLING',
                details: {
                    program,
                    month,
                    recordCount: billableData.length,
                    filename
                },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.send(excelBuffer);
    } catch (error) {
        console.error('Billing export error:', error);
        res.status(500).json({ error: 'Failed to generate billing export' });
    }
});

// Get billing summary
router.get('/summary', async (req, res) => {
    try {
        const { month } = req.query;
        const targetMonth = month || new Date().toISOString().substring(0, 7); // YYYY-MM

        // Get time logs for the month
        const timeLogs = await prisma.timeLog.findMany({
            where: {
                practiceId: req.user.practiceId,
                month: targetMonth
            },
            include: {
                patient: true
            }
        });

        // Calculate billing summary
        const summary = {
            month: targetMonth,
            totalPatients: timeLogs.length,
            ccmPatients: timeLogs.filter(log => log.minutes >= 40).length,
            pcmPatients: timeLogs.filter(log => log.minutes >= 30).length,
            totalMinutes: timeLogs.reduce((sum, log) => sum + log.minutes, 0),
            billableMinutes: timeLogs
                .filter(log => log.minutes >= 30)
                .reduce((sum, log) => sum + log.minutes, 0),
            estimatedRevenue: {
                ccm: timeLogs
                    .filter(log => log.minutes >= 40)
                    .reduce((sum, log) => {
                        const baseUnits = 1; // 99490
                        const additionalUnits = Math.floor((log.minutes - 40) / 20);
                        return sum + (baseUnits + additionalUnits) * 42; // Approximate reimbursement
                    }, 0),
                pcm: timeLogs
                    .filter(log => log.minutes >= 30)
                    .reduce((sum, log) => {
                        const baseUnits = 1; // 99426
                        const additionalUnits = Math.floor((log.minutes - 30) / 30);
                        return sum + (baseUnits + additionalUnits) * 35; // Approximate reimbursement
                    }, 0)
            }
        };

        res.json(summary);
    } catch (error) {
        console.error('Billing summary error:', error);
        res.status(500).json({ error: 'Failed to get billing summary' });
    }
});

// Get CPT code information
router.get('/cpt-codes', async (req, res) => {
    try {
        const cptCodes = {
            CCM: [
                {
                    code: '99490',
                    description: 'Chronic care management services, first 20 minutes',
                    timeRequirement: '20 minutes',
                    frequency: 'Monthly'
                },
                {
                    code: '99439',
                    description: 'Chronic care management services, each additional 20 minutes',
                    timeRequirement: '20 minutes',
                    frequency: 'Monthly'
                }
            ],
            PCM: [
                {
                    code: '99426',
                    description: 'Principal care management services, first 30 minutes',
                    timeRequirement: '30 minutes',
                    frequency: 'Monthly'
                },
                {
                    code: '99427',
                    description: 'Principal care management services, each additional 30 minutes',
                    timeRequirement: '30 minutes',
                    frequency: 'Monthly'
                }
            ]
        };

        res.json(cptCodes);
    } catch (error) {
        console.error('Get CPT codes error:', error);
        res.status(500).json({ error: 'Failed to get CPT codes' });
    }
});

// Get ICD-10 lookup
router.get('/icd10-lookup', async (req, res) => {
    try {
        const { search } = req.query;

        if (!search || search.length < 3) {
            return res.status(400).json({ error: 'Search term must be at least 3 characters' });
        }

        // In a real implementation, you would query an ICD-10 database
        // For now, we'll return mock data
        const mockResults = [
            {
                code: 'E11.9',
                description: 'Type 2 diabetes mellitus without complications',
                category: 'Endocrine, nutritional and metabolic diseases'
            },
            {
                code: 'I10',
                description: 'Essential hypertension',
                category: 'Diseases of the circulatory system'
            },
            {
                code: 'M79.3',
                description: 'Panniculitis, unspecified',
                category: 'Diseases of the musculoskeletal system and connective tissue'
            }
        ].filter(item =>
            item.code.toLowerCase().includes(search.toLowerCase()) ||
            item.description.toLowerCase().includes(search.toLowerCase())
        );

        res.json(mockResults);
    } catch (error) {
        console.error('ICD-10 lookup error:', error);
        res.status(500).json({ error: 'Failed to lookup ICD-10 codes' });
    }
});

module.exports = router;
