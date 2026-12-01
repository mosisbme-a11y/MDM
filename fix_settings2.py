with open("src/components/SettingsView.tsx", "r") as f:
    content = f.read()

# Add ShieldCheck to lucide-react imports if missing
if "ShieldCheck" not in content:
    content = content.replace("import {\n  Settings,", "import {\n  ShieldCheck,\n  Settings,")

# Replace shoppingbag icon in national spec card with filetext or shieldcheck
content = content.replace("""                  {
                    id: 'national-spec',
                    title: 'National Spec Upload (Item List & Specifications)',
                    targetView: 'Procurement Management -> National Spec',
                    countLabel: `${programMdRecords.length.toLocaleString()} items`,
                    desc: 'Upload National Specification spreadsheets containing item lists and full item specifications.',
                    buttonLabel: 'Upload National Spec',
                    icon: ShieldCheck,
                    color: 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30',
                    action: () => setIsProgramMdUploadOpen(true)
                  },""", """                  {
                    id: 'national-spec',
                    title: 'National Spec Upload (Item List & Specifications)',
                    targetView: 'Procurement Management -> National Spec',
                    countLabel: `${programMdRecords.length.toLocaleString()} items`,
                    desc: 'Upload National Specification spreadsheets containing item lists and full item specifications.',
                    buttonLabel: 'Upload National Spec',
                    icon: FileText,
                    color: 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30',
                    action: () => setIsProgramMdUploadOpen(true)
                  },""")

with open("src/components/SettingsView.tsx", "w") as f:
    f.write(content)
print("SUCCESS2")
