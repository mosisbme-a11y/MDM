with open("src/components/SettingsView.tsx", "r") as f:
    content = f.read()

old_block = """                  {
                    id: 'program-md-agreement',
                    title: 'National Spec Upload (Item List Agreement File & HP / Program MD Upload (10-Column) Specifications)',
                    targetView: 'Agreement & HP Program MD',
                    countLabel: `${programMdRecords.length.toLocaleString()} records`,
                    desc: 'Upload 10-column Agreement Requisitions / HP Program MD spreadsheet (SAP PO, Item Description, Amount ETB, Supplier, Device Owner).',
                    buttonLabel: 'Upload National Spec',
                    icon: ShoppingBag,
                    color: 'text-blue-400 bg-blue-500/20 border-blue-500/30',
                    action: () => setIsProgramMdUploadOpen(true)
                  },"""

new_block = """                  {
                    id: 'national-spec',
                    title: 'National Spec Upload (Item List & Specifications)',
                    targetView: 'Procurement Management -> National Spec',
                    countLabel: `${programMdRecords.length.toLocaleString()} items`,
                    desc: 'Upload National Specification spreadsheets containing item lists and full item specifications.',
                    buttonLabel: 'Upload National Spec',
                    icon: ShieldCheck,
                    color: 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30',
                    action: () => setIsProgramMdUploadOpen(true)
                  },"""

if old_block in content:
    content = content.replace(old_block, new_block)
    with open("src/components/SettingsView.tsx", "w") as f:
        f.write(content)
    print("SUCCESS")
else:
    print("NOT FOUND")
