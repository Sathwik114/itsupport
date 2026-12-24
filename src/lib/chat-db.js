import { prisma } from "./prisma";

let ensureTablePromise = null;

export async function ensureChatMessagesTable() {
  if (!ensureTablePromise) {
    ensureTablePromise = prisma
      .$executeRawUnsafe(`
        IF OBJECT_ID('dbo.ITSChatMessages', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSChatMessages (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            ConversationKey NVARCHAR(100) NOT NULL,
            SenderEmpID NVARCHAR(20) NOT NULL,
            ReceiverEmpID NVARCHAR(20) NULL,
            EncryptedMessage NVARCHAR(MAX) NOT NULL,
            MessageHash NVARCHAR(64) NOT NULL,
            FileName NVARCHAR(255) NULL,
            FileType NVARCHAR(120) NULL,
            FileData VARBINARY(MAX) NULL,
            IsForwarded BIT NOT NULL CONSTRAINT DF_ITSChatMessages_IsForwarded DEFAULT 0,
            IsGroupMembershipUpdate BIT NOT NULL CONSTRAINT DF_ITSChatMessages_IsGroupMembershipUpdate DEFAULT 0,
            EditedAt DATETIME2 NULL,
            DeletedForSender BIT NOT NULL CONSTRAINT DF_ITSChatMessages_DeletedForSender DEFAULT 0,
            DeletedForEveryone BIT NOT NULL CONSTRAINT DF_ITSChatMessages_DeletedForEveryone DEFAULT 0,
            DeletedByName NVARCHAR(100) NULL,
            DeliveredAt DATETIME2 NULL,
            SeenAt DATETIME2 NULL,
            CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ITSChatMessages_CreatedAt DEFAULT SYSDATETIME()
          );
          CREATE INDEX IX_ITSChatMessages_Conv_CreatedAt
            ON dbo.ITSChatMessages (ConversationKey, CreatedAt);
        END
        ELSE
        BEGIN
          IF COL_LENGTH('dbo.ITSChatMessages', 'SenderName') IS NOT NULL
            ALTER TABLE dbo.ITSChatMessages DROP COLUMN SenderName;

          IF COL_LENGTH('dbo.ITSChatMessages', 'FileName') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD FileName NVARCHAR(255) NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'FileType') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD FileType NVARCHAR(120) NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'FileData') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD FileData VARBINARY(MAX) NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'IsForwarded') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD IsForwarded BIT NOT NULL CONSTRAINT DF_ITSChatMessages_IsForwarded DEFAULT 0;

          IF COL_LENGTH('dbo.ITSChatMessages', 'IsGroupMembershipUpdate') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD IsGroupMembershipUpdate BIT NOT NULL CONSTRAINT DF_ITSChatMessages_IsGroupMembershipUpdate DEFAULT 0;

          IF COL_LENGTH('dbo.ITSChatMessages', 'EditedAt') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD EditedAt DATETIME2 NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'DeletedForSender') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD DeletedForSender BIT NOT NULL CONSTRAINT DF_ITSChatMessages_DeletedForSender DEFAULT 0;

          IF COL_LENGTH('dbo.ITSChatMessages', 'DeletedForEveryone') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD DeletedForEveryone BIT NOT NULL CONSTRAINT DF_ITSChatMessages_DeletedForEveryone DEFAULT 0;

          IF COL_LENGTH('dbo.ITSChatMessages', 'DeletedByName') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD DeletedByName NVARCHAR(100) NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'DeliveredAt') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD DeliveredAt DATETIME2 NULL;

          IF COL_LENGTH('dbo.ITSChatMessages', 'SeenAt') IS NULL
            ALTER TABLE dbo.ITSChatMessages ADD SeenAt DATETIME2 NULL;
        END

        IF OBJECT_ID('dbo.ITSUserMast', 'U') IS NOT NULL
        BEGIN
          IF COL_LENGTH('dbo.ITSUserMast', 'Active') IS NULL
            ALTER TABLE dbo.ITSUserMast ADD Active NCHAR(1) NOT NULL CONSTRAINT DF_ITSUserMast_Active DEFAULT 'Y';

          IF COL_LENGTH('dbo.ITSUserMast', 'IsOnline') IS NULL
            ALTER TABLE dbo.ITSUserMast ADD IsOnline BIT NOT NULL CONSTRAINT DF_ITSUserMast_IsOnline DEFAULT 0;

          IF COL_LENGTH('dbo.ITSUserMast', 'Theme') IS NULL
            ALTER TABLE dbo.ITSUserMast ADD Theme NVARCHAR(10) NOT NULL CONSTRAINT DF_ITSUserMast_Theme DEFAULT 'light';

          IF COL_LENGTH('dbo.ITSUserMast', 'LastSeenAt') IS NULL
            ALTER TABLE dbo.ITSUserMast ADD LastSeenAt DATETIME2 NULL;
          IF COL_LENGTH('dbo.ITSUserMast', 'LevUpdtBy') IS NULL
            ALTER TABLE dbo.ITSUserMast ADD LevUpdtBy NVARCHAR(100) NULL;
        END

        IF OBJECT_ID('dbo.ITSUserPresence', 'U') IS NOT NULL
          DROP TABLE dbo.ITSUserPresence;

        IF OBJECT_ID('dbo.ITSChatUserHidden', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSChatUserHidden (
            EmpID NVARCHAR(20) NOT NULL,
            MessageId INT NOT NULL,
            CONSTRAINT PK_ITSChatUserHidden PRIMARY KEY (EmpID, MessageId)
          );
        END

        IF OBJECT_ID('dbo.ITSChatGroups', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSChatGroups (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            Name NVARCHAR(100) NOT NULL,
            CreatedByEmpID NVARCHAR(20) NOT NULL,
            CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ITSChatGroups_CreatedAt DEFAULT SYSDATETIME()
          );
        END

        IF OBJECT_ID('dbo.ITSChatGroupMembers', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSChatGroupMembers (
            GroupId INT NOT NULL,
            EmpID NVARCHAR(20) NOT NULL,
            CONSTRAINT PK_ITSChatGroupMembers PRIMARY KEY (GroupId, EmpID)
          );
        END

        IF OBJECT_ID('DF_ITSChatMessages_CreatedAt', 'D') IS NOT NULL
          AND OBJECT_DEFINITION(OBJECT_ID('DF_ITSChatMessages_CreatedAt')) LIKE '%SYSUTCDATETIME%'
        BEGIN
          ALTER TABLE dbo.ITSChatMessages DROP CONSTRAINT DF_ITSChatMessages_CreatedAt;
          ALTER TABLE dbo.ITSChatMessages ADD CONSTRAINT DF_ITSChatMessages_CreatedAt DEFAULT SYSDATETIME() FOR CreatedAt;
        END

        IF OBJECT_ID('DF_ITSChatGroups_CreatedAt', 'D') IS NOT NULL
          AND OBJECT_DEFINITION(OBJECT_ID('DF_ITSChatGroups_CreatedAt')) LIKE '%SYSUTCDATETIME%'
        BEGIN
          ALTER TABLE dbo.ITSChatGroups DROP CONSTRAINT DF_ITSChatGroups_CreatedAt;
          ALTER TABLE dbo.ITSChatGroups ADD CONSTRAINT DF_ITSChatGroups_CreatedAt DEFAULT SYSDATETIME() FOR CreatedAt;
        END

        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        EXEC sys.sp_getapplock
          @Resource = N'ITSupportLocalTimeMigration',
          @LockMode = N'Exclusive',
          @LockOwner = N'Transaction';

        IF OBJECT_ID('dbo.ITSLocalTimeMigrations', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSLocalTimeMigrations (
            MigrationKey NVARCHAR(100) NOT NULL PRIMARY KEY,
            AppliedAt DATETIME2 NOT NULL
          );
        END

        IF NOT EXISTS (
          SELECT 1 FROM dbo.ITSLocalTimeMigrations
          WHERE MigrationKey = N'chat-datetime2-utc-to-local-v1'
        )
        BEGIN
          DECLARE @ChatLocalOffsetMinutes INT = DATEPART(TZOFFSET, SYSDATETIMEOFFSET());

          UPDATE dbo.ITSChatMessages
          SET
            CreatedAt = DATEADD(MINUTE, @ChatLocalOffsetMinutes, CreatedAt),
            EditedAt = CASE WHEN EditedAt IS NULL THEN NULL ELSE DATEADD(MINUTE, @ChatLocalOffsetMinutes, EditedAt) END,
            DeliveredAt = CASE WHEN DeliveredAt IS NULL THEN NULL ELSE DATEADD(MINUTE, @ChatLocalOffsetMinutes, DeliveredAt) END,
            SeenAt = CASE WHEN SeenAt IS NULL THEN NULL ELSE DATEADD(MINUTE, @ChatLocalOffsetMinutes, SeenAt) END;

          UPDATE dbo.ITSChatGroups
          SET CreatedAt = DATEADD(MINUTE, @ChatLocalOffsetMinutes, CreatedAt);

          UPDATE dbo.ITSUserMast
          SET LastSeenAt = DATEADD(MINUTE, @ChatLocalOffsetMinutes, LastSeenAt)
          WHERE LastSeenAt IS NOT NULL;

          INSERT INTO dbo.ITSLocalTimeMigrations (MigrationKey, AppliedAt)
          VALUES (N'chat-datetime2-utc-to-local-v1', SYSDATETIME());
        END
        COMMIT TRANSACTION;
      `)
      .catch((error) => {
        ensureTablePromise = null;
        throw error;
      });
  }

  return ensureTablePromise;
}

export async function setUserPresence(empId, isOnline) {
  const normalized = String(empId || "").trim().slice(0, 20);
  if (!normalized) return;

  await ensureChatMessagesTable();
  const onlineFlag = isOnline ? 1 : 0;

  await prisma.$executeRaw`
    UPDATE dbo.ITSUserMast
    SET
      IsOnline = ${onlineFlag},
      LastSeenAt = SYSDATETIME()
    WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${normalized})
  `;

  if (isOnline) {
    await prisma.$executeRaw`
      UPDATE dbo.ITSChatMessages
      SET DeliveredAt = SYSDATETIME()
      WHERE LOWER(LTRIM(RTRIM(ISNULL(ReceiverEmpID, '')))) = LOWER(${normalized})
        AND DeliveredAt IS NULL
    `;
  }
}

export async function getUserTheme(empId) {
  const normalized = String(empId || "").trim().slice(0, 20);
  if (!normalized) return "light";

  await ensureChatMessagesTable();
  const rows = await prisma.$queryRaw`
    SELECT TOP 1 Theme
    FROM dbo.ITSUserMast
    WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${normalized})
  `;
  const row = Array.isArray(rows) ? rows[0] : null;
  return String(row?.Theme || "").trim().toLowerCase() === "dark"
    ? "dark"
    : "light";
}

export async function setUserTheme(empId, theme) {
  const normalized = String(empId || "").trim().slice(0, 20);
  const safeTheme = theme === "light" ? "light" : "dark";
  if (!normalized) return safeTheme;

  await ensureChatMessagesTable();
  const updatedRows = await prisma.$executeRaw`
    UPDATE dbo.ITSUserMast
    SET Theme = ${safeTheme}
    WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${normalized})
  `;
  if (updatedRows === 0) {
    throw new Error("Unable to find the user theme record.");
  }
  return safeTheme;
}

export async function isUserCurrentlyOnline(empId) {
  const normalized = String(empId || "").trim();
  if (!normalized) return false;

  await ensureChatMessagesTable();
  const rows = await prisma.$queryRaw`
    SELECT TOP 1 IsOnline, LastSeenAt
    FROM dbo.ITSUserMast
    WHERE LOWER(LTRIM(RTRIM(EmpID))) = LOWER(${normalized})
      AND IsOnline = 1
      AND LastSeenAt >= DATEADD(SECOND, -30, SYSDATETIME())
  `;

  return Array.isArray(rows) && rows.length > 0;
}

export function buildConversationKey(currentEmpId, targetConversationId) {
  const id = String(targetConversationId || "").trim();
  if (
    id === "channel-it-help-desk" ||
    id === "channel-gti-members" ||
    id === "channel-it-personal"
  ) {
    return { key: id, isGroup: true, receiverEmpId: null };
  }

  if (/^group-\d+$/.test(id)) {
    return { key: id, isGroup: true, receiverEmpId: null };
  }

  if (id.startsWith("user-")) {
    const otherEmpId = id.slice(5).trim();
    const pair = [
      String(currentEmpId || "").trim().toLowerCase(),
      otherEmpId.toLowerCase(),
    ].sort();
    return {
      key: `dm:${pair[0]}:${pair[1]}`,
      isGroup: false,
      receiverEmpId: otherEmpId,
    };
  }

  return null;
}

