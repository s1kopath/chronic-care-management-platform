const express = require('express');
const puppeteer = require('puppeteer');
const { PrismaClient } = require('@prisma/client');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Generate daily report
router.post('/daily/run', async (req, res) => {
    try {
        const { date } = req.query;
        const reportDate = date ? new Date(date) : new Date();
        reportDate.setHours(0, 0, 0, 0);

        // Get practice daily report config
        const config = await prisma.dailyReportConfig.findFirst({
            where: {
                practiceId: req.user.practiceId,
                enabled: true
            }
        });

        if (!config) {
            return res.status(404).json({ error: 'Daily report configuration not found' });
        }

        // Get practice data for the date
        const practice = await prisma.practice.findUnique({
            where: { id: req.user.practiceId },
            include: {
                users: {
                    where: { status: 'ACTIVE' }
                }
            }
        });

        // Get encounters for the date
        const encounters = await prisma.encounter.findMany({
            where: {
                practiceId: req.user.practiceId,
                date: {
                    gte: reportDate,
                    lt: new Date(reportDate.getTime() + 24 * 60 * 60 * 1000)
                }
            },
            include: {
                patient: true,
                coordinator: true,
                carePlans: true,
                progressNotes: true,
                consents: true,
                requests: true
            }
        });

        // Get time logs for the month
        const month = reportDate.toISOString().substring(0, 7); // YYYY-MM
        const timeLogs = await prisma.timeLog.findMany({
            where: {
                practiceId: req.user.practiceId,
                month
            },
            include: {
                patient: true,
                coordinator: true
            }
        });

        // Generate provider report
        const providerReport = await generateProviderReport({
            practice,
            encounters,
            timeLogs,
            date: reportDate,
            config
        });

        // Generate billing report
        const billingReport = await generateBillingReport({
            practice,
            encounters,
            timeLogs,
            date: reportDate
        });

        // Save report records
        const report = await prisma.report.create({
            data: {
                practiceId: req.user.practiceId,
                type: 'PROVIDER',
                date: reportDate,
                files: [
                    { type: 'provider', url: providerReport.url, filename: providerReport.filename },
                    { type: 'billing', url: billingReport.url, filename: billingReport.filename }
                ],
                generatedBy: req.user.id
            }
        });

        // Log audit
        await prisma.auditLog.create({
            data: {
                userId: req.user.id,
                action: 'GENERATE_DAILY_REPORT',
                resource: 'REPORT',
                resourceId: report.id,
                details: { date: reportDate, type: 'daily' },
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });

        res.json({
            report,
            providerReport,
            billingReport,
            message: 'Daily report generated successfully'
        });
    } catch (error) {
        console.error('Generate daily report error:', error);
        res.status(500).json({ error: 'Failed to generate daily report' });
    }
});

// Get report
router.get('/:id', async (req, res) => {
    try {
        const report = await prisma.report.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            },
            include: {
                generatedByUser: true
            }
        });

        if (!report) {
            return res.status(404).json({ error: 'Report not found' });
        }

        res.json(report);
    } catch (error) {
        console.error('Get report error:', error);
        res.status(500).json({ error: 'Failed to fetch report' });
    }
});

// Download report file
router.get('/:id/download', async (req, res) => {
    try {
        const { fileType } = req.query;

        const report = await prisma.report.findFirst({
            where: {
                id: req.params.id,
                practiceId: req.user.practiceId
            }
        });

        if (!report) {
            return res.status(404).json({ error: 'Report not found' });
        }

        const file = report.files.find(f => f.type === fileType);
        if (!file) {
            return res.status(404).json({ error: 'File not found' });
        }

        // In a real implementation, you would stream the file from S3
        // For now, we'll return the file info
        res.json({
            url: file.url,
            filename: file.filename,
            type: file.type
        });
    } catch (error) {
        console.error('Download report error:', error);
        res.status(500).json({ error: 'Failed to download report' });
    }
});

// Get report history
router.get('/', async (req, res) => {
    try {
        const { page = 1, limit = 50, type } = req.query;

        const where = {
            practiceId: req.user.practiceId
        };

        if (type) {
            where.type = type;
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [reports, total] = await Promise.all([
            prisma.report.findMany({
                where,
                include: {
                    generatedByUser: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    }
                },
                skip,
                take: parseInt(limit),
                orderBy: { date: 'desc' }
            }),
            prisma.report.count({ where })
        ]);

        res.json({
            reports,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Get reports error:', error);
        res.status(500).json({ error: 'Failed to fetch reports' });
    }
});

// Helper function to generate provider report
async function generateProviderReport({ practice, encounters, timeLogs, date, config }) {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Daily CCM Report - ${practice.name} - ${date.toISOString().split('T')[0]}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { text-align: center; margin-bottom: 30px; }
        .section { margin-bottom: 25px; }
        .section h2 { color: #333; border-bottom: 2px solid #007bff; padding-bottom: 5px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
        th { background-color: #f2f2f2; }
        .summary { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
        .footer { margin-top: 30px; text-align: center; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Daily Chronic Care Management Report</h1>
        <h2>${practice.name}</h2>
        <p>Report Date: ${date.toLocaleDateString()}</p>
      </div>

      <div class="section">
        <h2>Summary</h2>
        <div class="summary">
          <p><strong>Total Encounters:</strong> ${encounters.length}</p>
          <p><strong>Completed Calls:</strong> ${encounters.filter(e => e.status === 'COMPLETED').length}</p>
          <p><strong>New Enrollments:</strong> ${encounters.filter(e => e.type === 'ENROLLMENT').length}</p>
          <p><strong>Monthly Calls:</strong> ${encounters.filter(e => e.type === 'MONTHLY').length}</p>
          <p><strong>AWV Calls:</strong> ${encounters.filter(e => e.type === 'AWV').length}</p>
        </div>
      </div>

      <div class="section">
        <h2>Patient Requests</h2>
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Type</th>
              <th>Details</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            ${encounters.flatMap(e => e.requests).map(request => `
              <tr>
                <td>${request.patient.firstName} ${request.patient.lastName}</td>
                <td>${request.type}</td>
                <td>${JSON.stringify(request.payload)}</td>
                <td>${new Date(request.createdAt).toLocaleDateString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="section">
        <h2>Time Tracking Summary</h2>
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Program</th>
              <th>Minutes This Month</th>
              <th>Coordinator</th>
            </tr>
          </thead>
          <tbody>
            ${timeLogs.map(log => `
              <tr>
                <td>${log.patient.firstName} ${log.patient.lastName}</td>
                <td>CCM/PCM</td>
                <td>${log.minutes}</td>
                <td>${log.coordinator.name}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="footer">
        <p>Generated on ${new Date().toLocaleString()} by ${practice.name}</p>
        <p>This report contains protected health information and should be handled according to HIPAA guidelines.</p>
      </div>
    </body>
    </html>
  `;

    await page.setContent(html);
    const pdf = await page.pdf({
        format: 'A4',
        printBackground: true
    });

    await browser.close();

    // In a real implementation, you would upload this to S3
    // For now, we'll return a mock URL
    return {
        url: `https://s3.amazonaws.com/bucket/reports/provider-${date.toISOString().split('T')[0]}.pdf`,
        filename: `provider-report-${date.toISOString().split('T')[0]}.pdf`
    };
}

// Helper function to generate billing report
async function generateBillingReport({ practice, encounters, timeLogs, date }) {
    // Generate CSV data for billing export
    const billingData = timeLogs.map(log => ({
        'Patient Name': `${log.patient.firstName} ${log.patient.lastName}`,
        'DOB': log.patient.dateOfBirth.toISOString().split('T')[0],
        'Program': 'CCM', // This would be determined by the program type
        'CPT Code': log.minutes >= 40 ? '99490' : 'N/A',
        'Minutes This Month': log.minutes,
        'ICD-10 Codes': log.patient.chronicConditions ?
            JSON.parse(log.patient.chronicConditions).map(c => c.icd10).join(', ') : '',
        'Service Date': date.toISOString().split('T')[0],
        'Coordinator': log.coordinator.name
    }));

    // In a real implementation, you would generate and upload CSV to S3
    return {
        url: `https://s3.amazonaws.com/bucket/reports/billing-${date.toISOString().split('T')[0]}.csv`,
        filename: `billing-export-${date.toISOString().split('T')[0]}.csv`,
        data: billingData
    };
}

module.exports = router;
