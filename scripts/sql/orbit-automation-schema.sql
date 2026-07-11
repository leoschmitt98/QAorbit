SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/*
  QA Orbit Automation - schema enxuto
  Banco alvo: orbit_automation
  Escopo: autenticacao, projetos, Smart Recorder e historico de execucoes de automacao.
*/

IF OBJECT_ID('dbo.UsuariosQaOrbit', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.UsuariosQaOrbit (
    UserId NVARCHAR(120) NOT NULL PRIMARY KEY,
    Nome NVARCHAR(180) NOT NULL,
    Email NVARCHAR(180) NOT NULL,
    RoleName NVARCHAR(40) NOT NULL,
    PasswordHash NVARCHAR(255) NOT NULL,
    PasswordSalt NVARCHAR(120) NOT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_UsuariosQaOrbit_Ativo DEFAULT (1),
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_UsuariosQaOrbit_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_UsuariosQaOrbit_UpdatedAt DEFAULT (SYSDATETIME())
  );

  CREATE UNIQUE INDEX UX_UsuariosQaOrbit_Email ON dbo.UsuariosQaOrbit (Email);
  CREATE INDEX IX_UsuariosQaOrbit_Ativo_RoleName ON dbo.UsuariosQaOrbit (Ativo, RoleName);
END
GO

IF OBJECT_ID('dbo.Projetos', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Projetos (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Nome NVARCHAR(200) NOT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_Projetos_Ativo DEFAULT (1),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_Projetos_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_Projetos_DataAtualizacao DEFAULT (SYSDATETIME())
  );

  CREATE UNIQUE INDEX UX_Projetos_Nome ON dbo.Projetos (Nome);
  CREATE INDEX IX_Projetos_Ativo_Nome ON dbo.Projetos (Ativo, Nome);
END
GO

IF OBJECT_ID('dbo.SmartRecorderSessions', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SmartRecorderSessions (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    ProjetoId INT NOT NULL,
    NomeFluxo NVARCHAR(250) NOT NULL,
    UrlInicial NVARCHAR(1000) NOT NULL,
    Ambiente NVARCHAR(120) NULL,
    Status NVARCHAR(40) NOT NULL CONSTRAINT DF_SmartRecorderSessions_Status DEFAULT ('recording'),
    Observacoes NVARCHAR(MAX) NULL,
    CaptureToken NVARCHAR(120) NULL,
    CaptureTokenExpiresAt DATETIME2(0) NULL,
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SmartRecorderSessions_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SmartRecorderSessions_AtualizadoEm DEFAULT (SYSDATETIME()),
    FinalizadoEm DATETIME2(0) NULL,
    CONSTRAINT FK_SmartRecorderSessions_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_SmartRecorderSessions_Usuarios FOREIGN KEY (CriadoPorUsuarioId) REFERENCES dbo.UsuariosQaOrbit (UserId)
  );

  CREATE INDEX IX_SmartRecorderSessions_ProjetoId ON dbo.SmartRecorderSessions (ProjetoId, AtualizadoEm DESC);
  CREATE INDEX IX_SmartRecorderSessions_CriadoPorUsuarioId ON dbo.SmartRecorderSessions (CriadoPorUsuarioId);
  CREATE INDEX IX_SmartRecorderSessions_Status ON dbo.SmartRecorderSessions (Status, AtualizadoEm DESC);
END
GO

IF COL_LENGTH('dbo.SmartRecorderSessions', 'CaptureToken') IS NULL
BEGIN
  ALTER TABLE dbo.SmartRecorderSessions ADD CaptureToken NVARCHAR(120) NULL;
END
GO

IF COL_LENGTH('dbo.SmartRecorderSessions', 'CaptureTokenExpiresAt') IS NULL
BEGIN
  ALTER TABLE dbo.SmartRecorderSessions ADD CaptureTokenExpiresAt DATETIME2(0) NULL;
END
GO

IF OBJECT_ID('dbo.SmartRecorderSteps', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SmartRecorderSteps (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    SessionId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL,
    Action NVARCHAR(40) NOT NULL,
    Title NVARCHAR(250) NULL,
    CurrentUrl NVARCHAR(1000) NULL,
    SelectorRecommended NVARCHAR(1000) NULL,
    SelectorFallback NVARCHAR(1000) NULL,
    SelectorReason NVARCHAR(500) NULL,
    ElementText NVARCHAR(500) NULL,
    TagName NVARCHAR(80) NULL,
    ElementType NVARCHAR(80) NULL,
    ElementId NVARCHAR(250) NULL,
    ElementName NVARCHAR(250) NULL,
    DataTestId NVARCHAR(250) NULL,
    DataCy NVARCHAR(250) NULL,
    DataTest NVARCHAR(250) NULL,
    AriaLabel NVARCHAR(250) NULL,
    RoleName NVARCHAR(120) NULL,
    Classes NVARCHAR(1000) NULL,
    InputValue NVARCHAR(MAX) NULL,
    ValueMode NVARCHAR(40) NULL,
    HtmlSnippet NVARCHAR(2000) NULL,
    ExpectedResult NVARCHAR(MAX) NULL,
    Notes NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_SmartRecorderSteps_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_SmartRecorderSteps_UpdatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_SmartRecorderSteps_Sessions FOREIGN KEY (SessionId) REFERENCES dbo.SmartRecorderSessions (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_SmartRecorderSteps_SessionId ON dbo.SmartRecorderSteps (SessionId, Ordem);
  CREATE INDEX IX_SmartRecorderSteps_Action ON dbo.SmartRecorderSteps (Action);
END
GO

IF OBJECT_ID('dbo.AutomationRuns', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AutomationRuns (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    Name NVARCHAR(250) NOT NULL,
    Type NVARCHAR(40) NOT NULL,
    Framework NVARCHAR(40) NOT NULL,
    BaseUrl NVARCHAR(1000) NULL,
    Status NVARCHAR(40) NOT NULL,
    StartedAt DATETIME2(0) NOT NULL,
    FinishedAt DATETIME2(0) NOT NULL,
    DurationMs INT NOT NULL CONSTRAINT DF_AutomationRuns_DurationMs DEFAULT (0),
    Total INT NOT NULL CONSTRAINT DF_AutomationRuns_Total DEFAULT (0),
    Passed INT NOT NULL CONSTRAINT DF_AutomationRuns_Passed DEFAULT (0),
    Failed INT NOT NULL CONSTRAINT DF_AutomationRuns_Failed DEFAULT (0),
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AutomationRuns_CreatedAt DEFAULT (SYSDATETIME())
  );

  CREATE INDEX IX_AutomationRuns_CreatedAt ON dbo.AutomationRuns (CreatedAt DESC);
  CREATE INDEX IX_AutomationRuns_Framework_Status ON dbo.AutomationRuns (Framework, Status);
END
GO

IF OBJECT_ID('dbo.AutomationRunItems', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AutomationRunItems (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    RunId NVARCHAR(120) NOT NULL,
    SpecName NVARCHAR(250) NULL,
    SpecPath NVARCHAR(1000) NULL,
    Framework NVARCHAR(40) NOT NULL,
    Status NVARCHAR(40) NOT NULL,
    ExitCode INT NOT NULL CONSTRAINT DF_AutomationRunItems_ExitCode DEFAULT (0),
    DurationMs INT NOT NULL CONSTRAINT DF_AutomationRunItems_DurationMs DEFAULT (0),
    MainError NVARCHAR(MAX) NULL,
    StdoutSanitized NVARCHAR(MAX) NULL,
    StderrSanitized NVARCHAR(MAX) NULL,
    CommandText NVARCHAR(1000) NULL,
    BaseUrl NVARCHAR(1000) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AutomationRunItems_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_AutomationRunItems_Runs FOREIGN KEY (RunId) REFERENCES dbo.AutomationRuns (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_AutomationRunItems_RunId ON dbo.AutomationRunItems (RunId, CreatedAt);
  CREATE INDEX IX_AutomationRunItems_Status ON dbo.AutomationRunItems (Status);
END
GO

IF OBJECT_ID('dbo.AutomationArtifacts', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AutomationArtifacts (
    Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    RunItemId NVARCHAR(120) NOT NULL,
    Type NVARCHAR(40) NOT NULL,
    Path NVARCHAR(1000) NOT NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AutomationArtifacts_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_AutomationArtifacts_RunItems FOREIGN KEY (RunItemId) REFERENCES dbo.AutomationRunItems (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_AutomationArtifacts_RunItemId ON dbo.AutomationArtifacts (RunItemId);
END
GO
