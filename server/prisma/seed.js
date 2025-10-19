const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

async function main() {
    console.log('Starting database seed...')

    // Create a practice
    const practice = await prisma.practice.create({
        data: {
            name: 'Demo Healthcare Practice',
            npi: '1234567890',
            timezone: 'America/New_York',
            callerId: '+1234567890',
            settings: {
                ccmMonthlyTargetMinutes: 40,
                pcmMonthlyTargetMinutes: 30,
                ccmAddOnMaxUnits: 2,
                pcmAddOnMaxUnits: 2
            }
        }
    })

    console.log('Created practice:', practice.name)

    // Create Super Admin user
    const superAdminPassword = await bcrypt.hash('admin123', 12)
    const superAdmin = await prisma.user.create({
        data: {
            name: 'Super Admin',
            email: 'admin@demo.com',
            role: 'SUPER_ADMIN',
            practiceId: practice.id,
            passwordHash: superAdminPassword,
            status: 'ACTIVE'
        }
    })

    console.log('Created super admin:', superAdmin.email)

    // Create Provider user
    const providerPassword = await bcrypt.hash('provider123', 12)
    const provider = await prisma.user.create({
        data: {
            name: 'Dr. Jane Smith',
            email: 'provider@demo.com',
            role: 'PROVIDER',
            practiceId: practice.id,
            passwordHash: providerPassword,
            status: 'ACTIVE'
        }
    })

    console.log('Created provider:', provider.email)

    // Create Care Coordinator user
    const coordinatorPassword = await bcrypt.hash('coordinator123', 12)
    const coordinator = await prisma.user.create({
        data: {
            name: 'Care Coordinator',
            email: 'coordinator@demo.com',
            role: 'CARE_COORDINATOR',
            practiceId: practice.id,
            passwordHash: coordinatorPassword,
            status: 'ACTIVE'
        }
    })

    console.log('Created coordinator:', coordinator.email)

    // Create sample patients
    const patients = [
        {
            firstName: 'John',
            lastName: 'Doe',
            dateOfBirth: new Date('1955-03-15'),
            gender: 'Male',
            phone: '+1234567890',
            email: 'john.doe@email.com',
            payer: 'Medicare',
            qmbFlag: false,
            lastVisitDate: new Date('2024-01-15'),
            chronicConditions: [
                { icd10: 'E11.9', name: 'Type 2 diabetes mellitus without complications', seriousnessLevel: 'serious' },
                { icd10: 'I10', name: 'Essential hypertension', seriousnessLevel: 'moderate' }
            ],
            medications: [
                { name: 'Metformin', dosage: '500mg', frequency: 'Twice daily' },
                { name: 'Lisinopril', dosage: '10mg', frequency: 'Once daily' }
            ],
            allergies: [
                { allergen: 'Penicillin', reaction: 'Rash' }
            ],
            ccmEligible: true,
            pcmEligible: true,
            apcmEligible: false,
            awvEligible: true
        },
        {
            firstName: 'Jane',
            lastName: 'Smith',
            dateOfBirth: new Date('1960-07-22'),
            gender: 'Female',
            phone: '+1234567891',
            email: 'jane.smith@email.com',
            payer: 'Medicare',
            qmbFlag: true,
            lastVisitDate: new Date('2024-01-10'),
            chronicConditions: [
                { icd10: 'E11.9', name: 'Type 2 diabetes mellitus without complications', seriousnessLevel: 'serious' },
                { icd10: 'I10', name: 'Essential hypertension', seriousnessLevel: 'moderate' },
                { icd10: 'M79.3', name: 'Panniculitis, unspecified', seriousnessLevel: 'serious' }
            ],
            medications: [
                { name: 'Insulin', dosage: '20 units', frequency: 'Twice daily' },
                { name: 'Amlodipine', dosage: '5mg', frequency: 'Once daily' }
            ],
            allergies: [],
            ccmEligible: true,
            pcmEligible: true,
            apcmEligible: true,
            awvEligible: true
        },
        {
            firstName: 'Robert',
            lastName: 'Johnson',
            dateOfBirth: new Date('1948-12-05'),
            gender: 'Male',
            phone: '+1234567892',
            email: 'robert.johnson@email.com',
            payer: 'Medicare',
            qmbFlag: false,
            lastVisitDate: new Date('2023-12-20'),
            chronicConditions: [
                { icd10: 'I10', name: 'Essential hypertension', seriousnessLevel: 'moderate' },
                { icd10: 'E78.5', name: 'Hyperlipidemia, unspecified', seriousnessLevel: 'moderate' }
            ],
            medications: [
                { name: 'Atorvastatin', dosage: '20mg', frequency: 'Once daily' },
                { name: 'Losartan', dosage: '50mg', frequency: 'Once daily' }
            ],
            allergies: [
                { allergen: 'Shellfish', reaction: 'Hives' }
            ],
            ccmEligible: true,
            pcmEligible: false,
            apcmEligible: false,
            awvEligible: true
        }
    ]

    for (const patientData of patients) {
        const patient = await prisma.patient.create({
            data: {
                ...patientData,
                practiceId: practice.id,
                chronicConditions: JSON.stringify(patientData.chronicConditions),
                medications: JSON.stringify(patientData.medications),
                allergies: JSON.stringify(patientData.allergies)
            }
        })

        // Create conditions for the patient
        for (const condition of patientData.chronicConditions) {
            await prisma.condition.create({
                data: {
                    patientId: patient.id,
                    icd10: condition.icd10,
                    name: condition.name,
                    seriousnessLevel: condition.seriousnessLevel
                }
            })
        }

        console.log('Created patient:', `${patient.firstName} ${patient.lastName}`)
    }

    // Create AI templates
    const aiTemplates = [
        {
            name: 'CCM Care Plan Template',
            type: 'care_plan',
            program: 'CCM',
            content: `# Chronic Care Management Care Plan

## Patient Information
- Name: {{patient.name}}
- Age: {{patient.age}}
- Gender: {{patient.gender}}

## Chronic Conditions
{{#each patient.chronicConditions}}
- {{name}} ({{icd10}})
{{/each}}

## Current Medications
{{#each patient.medications}}
- {{name}} {{dosage}} {{frequency}}
{{/each}}

## Care Goals
1. Optimize medication adherence
2. Monitor chronic conditions
3. Coordinate care with specialists
4. Provide patient education

## Care Plan
Based on the patient's chronic conditions and current medications, the following care plan is recommended:

1. **Medication Management**: Review and optimize current medications for {{patient.chronicConditions.[0].name}} and other conditions.

2. **Monitoring**: Regular monitoring of blood pressure, blood glucose, and other relevant parameters.

3. **Lifestyle Modifications**: Provide education on diet, exercise, and lifestyle changes to manage chronic conditions.

4. **Care Coordination**: Coordinate with specialists as needed for optimal care management.

## Follow-up
- Monthly check-ins via phone
- Quarterly medication review
- Annual comprehensive assessment

## Notes
{{encounter.transcript}}`,
            variables: ['patient', 'encounter']
        },
        {
            name: 'PCM Care Plan Template',
            type: 'care_plan',
            program: 'PCM',
            content: `# Principal Care Management Care Plan

## Patient Information
- Name: {{patient.name}}
- Age: {{patient.age}}
- Primary Condition: {{patient.chronicConditions.[0].name}}

## Principal Condition Management
The patient's principal condition requiring intensive management is {{patient.chronicConditions.[0].name}}.

## Care Plan
1. **Intensive Monitoring**: Close monitoring of the principal condition
2. **Medication Optimization**: Ensure optimal medication regimen
3. **Specialist Coordination**: Coordinate with relevant specialists
4. **Patient Education**: Provide comprehensive education about the condition

## Follow-up Schedule
- Bi-weekly check-ins
- Monthly medication review
- Quarterly specialist coordination

## Notes
{{encounter.transcript}}`,
            variables: ['patient', 'encounter']
        },
        {
            name: 'Progress Note Template',
            type: 'progress_note',
            program: null,
            content: `# Progress Note

**Date**: {{encounter.date}}
**Patient**: {{patient.name}}
**Encounter Type**: {{encounter.type}}
**Duration**: {{encounter.duration}} minutes

## Chief Complaint
Patient contacted for {{encounter.program}} program follow-up.

## History of Present Illness
{{encounter.transcript}}

## Assessment and Plan
Based on the conversation:

1. **Medication Adherence**: {{#if patient.medications}}Patient reports taking medications as prescribed.{{else}}No current medications.{{/if}}

2. **Symptom Management**: Patient reports {{#if encounter.questionnaireData.symptoms}}{{encounter.questionnaireData.symptoms}}{{else}}no new symptoms{{/if}}.

3. **Follow-up**: {{#if encounter.questionnaireData.followUpNeeded}}Follow-up appointment scheduled.{{else}}No immediate follow-up needed.{{/if}}

## Care Coordination
{{#if encounter.questionnaireData.specialistVisit}}Patient seen by specialist recently.{{else}}No recent specialist visits.{{/if}}

## Patient Education
Provided education on {{encounter.program}} program benefits and self-management strategies.

## Next Steps
- Continue current care plan
- Monthly follow-up call scheduled
- {{#if encounter.questionnaireData.medicationChanges}}Medication changes discussed with provider{{else}}No medication changes needed{{/if}}`,
            variables: ['patient', 'encounter']
        }
    ]

    for (const template of aiTemplates) {
        await prisma.aiTemplate.create({
            data: {
                ...template,
                practiceId: practice.id,
                variables: JSON.stringify(template.variables)
            }
        })
        console.log('Created AI template:', template.name)
    }

    // Create daily report configuration
    await prisma.dailyReportConfig.create({
        data: {
            practiceId: practice.id,
            time: '19:00',
            recipients: ['provider@demo.com', 'biller@demo.com'],
            encryptionPassphrase: 'demo-passphrase-change-in-production',
            enabled: true
        }
    })

    console.log('Created daily report configuration')

    console.log('Database seed completed successfully!')
    console.log('\nDemo credentials:')
    console.log('Super Admin: admin@demo.com / admin123')
    console.log('Provider: provider@demo.com / provider123')
    console.log('Care Coordinator: coordinator@demo.com / coordinator123')
}

main()
    .catch((e) => {
        console.error(e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
