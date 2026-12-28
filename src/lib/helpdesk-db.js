import { prisma } from "./prisma";

let ensureHelpdeskPromise = null;

export async function ensureHelpdeskTables() {
  if (!ensureHelpdeskPromise) {
    ensureHelpdeskPromise = prisma
      .$executeRawUnsafe(`
        IF OBJECT_ID('dbo.ITSHelpdeskRequests', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSHelpdeskRequests (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            RequesterEmpID NVARCHAR(20) NOT NULL,
            Description NVARCHAR(MAX) NOT NULL,
            FileName NVARCHAR(255) NULL,
            FileType NVARCHAR(120) NULL,
            FileData VARBINARY(MAX) NULL,
            Status NVARCHAR(20) NOT NULL CONSTRAINT DF_ITSHelpdeskRequests_Status DEFAULT 'pending',
            TookOverByEmpID NVARCHAR(20) NULL,
            TookOverAt DATETIME2 NULL,
            CompletedByEmpID NVARCHAR(20) NULL,
            CompletedAt DATETIME2 NULL,
            CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ITSHelpdeskRequests_CreatedAt DEFAULT SYSDATETIME()
          );
          CREATE INDEX IX_ITSHelpdeskRequests_Status_CreatedAt
            ON dbo.ITSHelpdeskRequests (Status, CreatedAt);
        END

        IF COL_LENGTH('dbo.ITSHelpdeskRequests', 'CompletedByEmpID') IS NULL
          ALTER TABLE dbo.ITSHelpdeskRequests ADD CompletedByEmpID NVARCHAR(20) NULL;

        IF COL_LENGTH('dbo.ITSHelpdeskRequests', 'CompletedAt') IS NULL
          ALTER TABLE dbo.ITSHelpdeskRequests ADD CompletedAt DATETIME2 NULL;

        IF OBJECT_ID('dbo.ITSTaskChatMessages', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.ITSTaskChatMessages (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            RequestId INT NOT NULL,
            SenderEmpID NVARCHAR(20) NOT NULL,
            EncryptedMessage NVARCHAR(MAX) NOT NULL,
            MessageHash NVARCHAR(64) NOT NULL,
            IsReadByRequester BIT NOT NULL CONSTRAINT DF_ITSTaskChat_ReadReq DEFAULT 0,
            IsReadByAssignee BIT NOT NULL CONSTRAINT DF_ITSTaskChat_ReadAssg DEFAULT 0,
            CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ITSTaskChat_CreatedAt DEFAULT SYSDATETIME()
          );
          CREATE INDEX IX_ITSTaskChatMessages_Req_CreatedAt
            ON dbo.ITSTaskChatMessages (RequestId, CreatedAt);
        END

        IF COL_LENGTH('dbo.ITSTaskChatMessages', 'FileName') IS NULL
          ALTER TABLE dbo.ITSTaskChatMessages ADD FileName NVARCHAR(255) NULL;

        IF COL_LENGTH('dbo.ITSTaskChatMessages', 'FileType') IS NULL
          ALTER TABLE dbo.ITSTaskChatMessages ADD FileType NVARCHAR(120) NULL;

        IF COL_LENGTH('dbo.ITSTaskChatMessages', 'FileData') IS NULL
          ALTER TABLE dbo.ITSTaskChatMessages ADD FileData VARBINARY(MAX) NULL;

        IF OBJECT_ID('DF_ITSHelpdeskRequests_CreatedAt', 'D') IS NOT NULL
          AND OBJECT_DEFINITION(OBJECT_ID('DF_ITSHelpdeskRequests_CreatedAt')) LIKE '%SYSUTCDATETIME%'
        BEGIN
          ALTER TABLE dbo.ITSHelpdeskRequests DROP CONSTRAINT DF_ITSHelpdeskRequests_CreatedAt;
          ALTER TABLE dbo.ITSHelpdeskRequests ADD CONSTRAINT DF_ITSHelpdeskRequests_CreatedAt DEFAULT SYSDATETIME() FOR CreatedAt;
        END

        IF OBJECT_ID('DF_ITSTaskChat_CreatedAt', 'D') IS NOT NULL
          AND OBJECT_DEFINITION(OBJECT_ID('DF_ITSTaskChat_CreatedAt')) LIKE '%SYSUTCDATETIME%'
        BEGIN
          ALTER TABLE dbo.ITSTaskChatMessages DROP CONSTRAINT DF_ITSTaskChat_CreatedAt;
          ALTER TABLE dbo.ITSTaskChatMessages ADD CONSTRAINT DF_ITSTaskChat_CreatedAt DEFAULT SYSDATETIME() FOR CreatedAt;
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
          WHERE MigrationKey = N'helpdesk-datetime2-utc-to-local-v1'
        )
        BEGIN
          DECLARE @HelpdeskLocalOffsetMinutes INT = DATEPART(TZOFFSET, SYSDATETIMEOFFSET());

          UPDATE dbo.ITSHelpdeskRequests
          SET
            CreatedAt = DATEADD(MINUTE, @HelpdeskLocalOffsetMinutes, CreatedAt),
            TookOverAt = CASE WHEN TookOverAt IS NULL THEN NULL ELSE DATEADD(MINUTE, @HelpdeskLocalOffsetMinutes, TookOverAt) END,
            CompletedAt = CASE WHEN CompletedAt IS NULL THEN NULL ELSE DATEADD(MINUTE, @HelpdeskLocalOffsetMinutes, CompletedAt) END;

          UPDATE dbo.ITSTaskChatMessages
          SET CreatedAt = DATEADD(MINUTE, @HelpdeskLocalOffsetMinutes, CreatedAt);

          INSERT INTO dbo.ITSLocalTimeMigrations (MigrationKey, AppliedAt)
          VALUES (N'helpdesk-datetime2-utc-to-local-v1', SYSDATETIME());
        END
        COMMIT TRANSACTION;
      `)
      .catch((error) => {
        ensureHelpdeskPromise = null;
        throw error;
      });
  }

  return ensureHelpdeskPromise;
}
