# PANTIASUHAN v2 — Discord Community Bot

## Instalasi
1. Install Node.js 20+; aktifkan MySQL di Laragon.
2. Database baru: import `database/pantiasuhan.sql`. Database bot lama: backup dahulu lalu import `database/upgrade_existing.sql` (tidak menghapus tabel tournament lama). Data tournament lama **tidak otomatis dimigrasikan** ke IWS.
3. Salin `.env.example` menjadi `.env`, isi token, CLIENT_ID (Application ID), GUILD_ID (Server ID), kredensial MySQL, ADMIN_ROLE_ID/STAFF_ROLE_ID. Jangan bagikan token.
4. Jalankan `npm install`, `npm run deploy`, lalu `npm start`. Bot harus memiliki izin Send Messages, Embed Links, View Channel, Read Message History; gunakan scopes bot dan applications.commands saat invite.

## Perintah
`/announce`, `/recruitment`, `/member`, `/team`, `/iws` semuanya satu command dengan menu pilihan. Isi ID Discord sebagai angka ID, bukan mention. List member/team dapat dilihat publik; panel bersifat ephemeral. Admin server atau role ID yang ditentukan dapat mengubah data. Recruitment button publik tetap berfungsi.

## Catatan
- Panel edit/delete langsung mengeksekusi setelah form dikirim; hapus bersifat permanen. Backup database.
- Recruitment accepted menambahkan database member; role Discord diatur manual.
- Database lokal hanya online saat komputer, Node.js dan MySQL aktif.
- Untuk announcement, bot memerlukan izin di channel tujuan.
- Jika memakai versi lama, deploy menghapus slash command `/tournament` dari server target, tetapi tidak menghapus tabel/data lamanya.


## Deploy ke Railway (Discord bot + MySQL)

1. Upload isi folder project ini ke GitHub. Jangan upload `.env`, token, atau `node_modules`.
2. Buat project Railway dari repository GitHub.
3. Tambahkan service **MySQL** di project Railway.
4. Pada service bot, isi Variables:
   - `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`
   - `ADMIN_ROLE_ID`, `STAFF_ROLE_ID`, `TICKET_CATEGORY_ID`, `MEMBER_ROLE_ID` jika digunakan.
   - Hubungkan variabel database ke service MySQL: `DB_HOST=${{MySQL.MYSQLHOST}}`, `DB_PORT=${{MySQL.MYSQLPORT}}`, `DB_USER=${{MySQL.MYSQLUSER}}`, `DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}`, `DB_NAME=${{MySQL.MYSQLDATABASE}}`. Sesuaikan nama referensi `MySQL` dengan nama service database Railway.
5. Import `database/pantiasuhan.sql` ke database Railway MySQL menggunakan client MySQL. Untuk database yang sudah ada, backup dahulu lalu jalankan `database/upgrade_existing.sql`.
6. Deploy service bot. Start command: `npm start`.
7. Setelah bot hidup, jalankan `npm run deploy` sekali untuk mendaftarkan slash commands. Bisa dilakukan dari Railway service command/one-off execution; jangan jadikan deploy commands sebagai start command.
8. Cek Logs. Bot akan mencetak `PANTIASUHAN online` dan `MySQL terhubung` bila keduanya berhasil.

Railway tidak otomatis meng-host database lokal dari komputer. Service bot harus terhubung ke database MySQL yang dapat diakses dari Railway.
