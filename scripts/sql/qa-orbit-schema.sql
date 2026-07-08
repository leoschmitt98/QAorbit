SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/*
  QA Orbit - esquema base
  Estrategia:
  - Banco guarda entidades, relacionamento, metadados e caminhos
  - Storage fisico continua para arquivos pesados: DOCX/PDF, GIF, PNG, Word e anexos
  - Execute este script no banco selecionado no SSMS, por exemplo QAOrbit
*/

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
END
GO

IF OBJECT_ID('dbo.Areas', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Areas (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Nome NVARCHAR(120) NOT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_Areas_Ativo DEFAULT (1),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_Areas_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_Areas_DataAtualizacao DEFAULT (SYSDATETIME())
  );

  CREATE UNIQUE INDEX UX_Areas_Nome ON dbo.Areas (Nome);
END
GO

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

IF OBJECT_ID('dbo.Modulos', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Modulos (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Nome NVARCHAR(200) NOT NULL,
    ProjetoId INT NOT NULL,
    PortalId INT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_Modulos_Ativo DEFAULT (1),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_Modulos_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_Modulos_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_Modulos_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
  );

  CREATE UNIQUE INDEX UX_Modulos_Projeto_Nome ON dbo.Modulos (ProjetoId, Nome);
  CREATE INDEX IX_Modulos_ProjetoId ON dbo.Modulos (ProjetoId);
END
GO

IF OBJECT_ID('dbo.ProjetoPortais', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ProjetoPortais (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    ProjetoId INT NOT NULL,
    Nome NVARCHAR(200) NOT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_ProjetoPortais_Ativo DEFAULT (1),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ProjetoPortais_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_ProjetoPortais_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ProjetoPortais_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
  );

  CREATE UNIQUE INDEX UX_ProjetoPortais_Projeto_Nome ON dbo.ProjetoPortais (ProjetoId, Nome);
  CREATE INDEX IX_ProjetoPortais_ProjetoId ON dbo.ProjetoPortais (ProjetoId);
END
GO

IF COL_LENGTH('dbo.Modulos', 'PortalId') IS NULL
BEGIN
  ALTER TABLE dbo.Modulos ADD PortalId INT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Modulos_ProjetoPortais')
BEGIN
  ALTER TABLE dbo.Modulos
  ADD CONSTRAINT FK_Modulos_ProjetoPortais FOREIGN KEY (PortalId) REFERENCES dbo.ProjetoPortais (Id);
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_Modulos_PortalId'
    AND object_id = OBJECT_ID('dbo.Modulos')
)
BEGIN
  CREATE INDEX IX_Modulos_PortalId ON dbo.Modulos (PortalId);
END
GO

IF OBJECT_ID('dbo.DocumentosFuncionais', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.DocumentosFuncionais (
    DocumentoId NVARCHAR(80) NOT NULL PRIMARY KEY,
    ProjetoId INT NOT NULL,
    ModuloId INT NOT NULL,
    Titulo NVARCHAR(250) NOT NULL,
    TipoDocumento NVARCHAR(80) NOT NULL,
    Versao NVARCHAR(50) NULL,
    Resumo NVARCHAR(MAX) NULL,
    Autor NVARCHAR(150) NULL,
    TagsJson NVARCHAR(MAX) NULL,
    NomeArquivo NVARCHAR(255) NULL,
    CaminhoStorage NVARCHAR(500) NULL,
    DownloadUrl NVARCHAR(500) NULL,
    MimeType NVARCHAR(120) NULL,
    TamanhoBytes BIGINT NULL,
    Ativo BIT NOT NULL CONSTRAINT DF_DocumentosFuncionais_Ativo DEFAULT (1),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_DocumentosFuncionais_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_DocumentosFuncionais_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_DocumentosFuncionais_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_DocumentosFuncionais_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );

  CREATE INDEX IX_DocumentosFuncionais_ProjetoModulo ON dbo.DocumentosFuncionais (ProjetoId, ModuloId);
END
GO

IF OBJECT_ID('dbo.Chamados', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Chamados (
    TicketId NVARCHAR(120) NOT NULL PRIMARY KEY,
    Titulo NVARCHAR(300) NOT NULL,
    DescricaoProblemaCliente NVARCHAR(MAX) NULL,
    ProjetoId INT NULL,
    TipoProduto NVARCHAR(50) NULL,
    AreaId INT NULL,
    PortalAreaNome NVARCHAR(120) NULL,
    ModuloId INT NULL,
    Ambiente NVARCHAR(120) NULL,
    Versao NVARCHAR(120) NULL,
    Origem NVARCHAR(80) NULL,
    BaseReferencia NVARCHAR(MAX) NULL,
    AccessUrl NVARCHAR(500) NULL,
    UsuarioAcesso NVARCHAR(150) NULL,
    SenhaAcesso NVARCHAR(150) NULL,
    EmpresaCodigo NVARCHAR(80) NULL,
    UnidadeCodigo NVARCHAR(80) NULL,
    BranchName NVARCHAR(255) NULL,
    ChangelogDev NVARCHAR(MAX) NULL,
    DocumentoBaseNome NVARCHAR(255) NULL,
    DocumentoBaseCaminho NVARCHAR(500) NULL,
    DocumentoBaseMimeType NVARCHAR(120) NULL,
    DocumentoBaseTamanhoBytes BIGINT NULL,
    CurrentStep INT NOT NULL CONSTRAINT DF_Chamados_CurrentStep DEFAULT (0),
    LifecycleStatus NVARCHAR(40) NOT NULL CONSTRAINT DF_Chamados_LifecycleStatus DEFAULT ('Em andamento'),
    PromptMode NVARCHAR(80) NULL,
    AiResponse NVARCHAR(MAX) NULL,
    CreatedByUserId NVARCHAR(120) NULL,
    UpdatedByUserId NVARCHAR(120) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_Chamados_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_Chamados_DataAtualizacao DEFAULT (SYSDATETIME()),
    DataFinalizacao DATETIME2(0) NULL,
    CONSTRAINT FK_Chamados_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_Chamados_Areas FOREIGN KEY (AreaId) REFERENCES dbo.Areas (Id),
    CONSTRAINT FK_Chamados_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );

  CREATE INDEX IX_Chamados_ProjetoModulo ON dbo.Chamados (ProjetoId, ModuloId);
  CREATE INDEX IX_Chamados_LifecycleStatus ON dbo.Chamados (LifecycleStatus);
END
GO

IF COL_LENGTH('dbo.Chamados', 'CreatedByUserId') IS NULL
BEGIN
  ALTER TABLE dbo.Chamados ADD CreatedByUserId NVARCHAR(120) NULL;
END
GO

IF COL_LENGTH('dbo.Chamados', 'UpdatedByUserId') IS NULL
BEGIN
  ALTER TABLE dbo.Chamados ADD UpdatedByUserId NVARCHAR(120) NULL;
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_Chamados_CreatedByUserId'
    AND object_id = OBJECT_ID('dbo.Chamados')
)
BEGIN
  CREATE INDEX IX_Chamados_CreatedByUserId ON dbo.Chamados (CreatedByUserId);
END
GO

IF OBJECT_ID('dbo.ChamadoAnexosSuporte', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoAnexosSuporte (
    Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    NomeArquivo NVARCHAR(255) NOT NULL,
    CaminhoStorage NVARCHAR(500) NULL,
    MimeType NVARCHAR(120) NULL,
    TamanhoBytes BIGINT NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoAnexosSuporte_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoAnexosSuporte_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );

  CREATE INDEX IX_ChamadoAnexosSuporte_TicketId ON dbo.ChamadoAnexosSuporte (TicketId);
END
GO

IF OBJECT_ID('dbo.ChamadoProblemas', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoProblemas (
    TicketId NVARCHAR(120) NOT NULL PRIMARY KEY,
    DescricaoEstruturada NVARCHAR(MAX) NULL,
    AnaliseInicial NVARCHAR(MAX) NULL,
    ComportamentoEsperado NVARCHAR(MAX) NULL,
    ComportamentoRelatado NVARCHAR(MAX) NULL,
    DocumentacaoRelacionada NVARCHAR(MAX) NULL,
    DadosTeste NVARCHAR(MAX) NULL,
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoProblemas_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoProblemas_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );
END
GO

IF OBJECT_ID('dbo.ChamadoRetestes', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoRetestes (
    TicketId NVARCHAR(120) NOT NULL PRIMARY KEY,
    PreCondicoes NVARCHAR(MAX) NULL,
    GifName NVARCHAR(255) NULL,
    GifPreviewUrl NVARCHAR(500) NULL,
    GifStoragePath NVARCHAR(500) NULL,
    ComportamentoObtido NVARCHAR(MAX) NULL,
    StatusReteste NVARCHAR(40) NOT NULL CONSTRAINT DF_ChamadoRetestes_StatusReteste DEFAULT ('Parcial'),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoRetestes_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoRetestes_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );
END
GO

IF OBJECT_ID('dbo.ChamadoRetesteQuadros', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoRetesteQuadros (
    QuadroId NVARCHAR(120) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    Nome NVARCHAR(255) NOT NULL,
    TimestampLabel NVARCHAR(50) NULL,
    Descricao NVARCHAR(MAX) NULL,
    FileName NVARCHAR(255) NULL,
    DownloadUrl NVARCHAR(500) NULL,
    CaminhoStorage NVARCHAR(500) NULL,
    PersistedAt DATETIME2(0) NULL,
    OrdemExibicao INT NOT NULL CONSTRAINT DF_ChamadoRetesteQuadros_OrdemExibicao DEFAULT (0),
    AnnotationsJson NVARCHAR(MAX) NULL,
    EditHistoryJson NVARCHAR(MAX) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoRetesteQuadros_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoRetesteQuadros_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );

  CREATE INDEX IX_ChamadoRetesteQuadros_TicketId ON dbo.ChamadoRetesteQuadros (TicketId, OrdemExibicao);
END
GO

IF OBJECT_ID('dbo.ChamadoRetestePassos', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoRetestePassos (
    PassoId NVARCHAR(120) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL,
    StatusPasso NVARCHAR(40) NOT NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoRetestePassos_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoRetestePassos_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );

  CREATE INDEX IX_ChamadoRetestePassos_TicketId ON dbo.ChamadoRetestePassos (TicketId, Ordem);
END
GO

IF OBJECT_ID('dbo.ChamadoRetestePassoQuadros', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoRetestePassoQuadros (
    PassoId NVARCHAR(120) NOT NULL,
    QuadroId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL CONSTRAINT DF_ChamadoRetestePassoQuadros_Ordem DEFAULT (0),
    CONSTRAINT PK_ChamadoRetestePassoQuadros PRIMARY KEY (PassoId, QuadroId),
    CONSTRAINT FK_ChamadoRetestePassoQuadros_Passos FOREIGN KEY (PassoId) REFERENCES dbo.ChamadoRetestePassos (PassoId) ON DELETE CASCADE,
    CONSTRAINT FK_ChamadoRetestePassoQuadros_Quadros FOREIGN KEY (QuadroId) REFERENCES dbo.ChamadoRetesteQuadros (QuadroId)
  );
END
GO

IF OBJECT_ID('dbo.ChamadoCenariosComplementares', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoCenariosComplementares (
    CenarioId NVARCHAR(120) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    Descricao NVARCHAR(MAX) NOT NULL,
    ModuloId INT NULL,
    ResultadoEsperado NVARCHAR(MAX) NULL,
    ResultadoObtido NVARCHAR(MAX) NULL,
    StatusCenario NVARCHAR(40) NOT NULL CONSTRAINT DF_ChamadoCenariosComplementares_Status DEFAULT ('Parcial'),
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoCenariosComplementares_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoCenariosComplementares_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE,
    CONSTRAINT FK_ChamadoCenariosComplementares_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );

  CREATE INDEX IX_ChamadoCenariosComplementares_TicketId ON dbo.ChamadoCenariosComplementares (TicketId);
END
GO

IF OBJECT_ID('dbo.ChamadoClassificacoes', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoClassificacoes (
    TicketId NVARCHAR(120) NOT NULL PRIMARY KEY,
    Reutilizavel BIT NOT NULL CONSTRAINT DF_ChamadoClassificacoes_Reutilizavel DEFAULT (0),
    ModuloPrincipalId INT NULL,
    Criticidade NVARCHAR(30) NOT NULL CONSTRAINT DF_ChamadoClassificacoes_Criticidade DEFAULT ('Media'),
    CandidatoAutomacao BIT NOT NULL CONSTRAINT DF_ChamadoClassificacoes_CandidatoAutomacao DEFAULT (0),
    NomeAutomacao NVARCHAR(255) NULL,
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoClassificacoes_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoClassificacoes_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE,
    CONSTRAINT FK_ChamadoClassificacoes_ModuloPrincipal FOREIGN KEY (ModuloPrincipalId) REFERENCES dbo.Modulos (Id)
  );
END
GO

IF OBJECT_ID('dbo.ChamadoClassificacaoModulosImpactados', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoClassificacaoModulosImpactados (
    TicketId NVARCHAR(120) NOT NULL,
    ModuloId INT NOT NULL,
    CONSTRAINT PK_ChamadoClassificacaoModulosImpactados PRIMARY KEY (TicketId, ModuloId),
    CONSTRAINT FK_ChamadoClassificacaoModulosImpactados_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE,
    CONSTRAINT FK_ChamadoClassificacaoModulosImpactados_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );
END
GO

IF OBJECT_ID('dbo.ChamadoDocumentosSelecionadosPrompt', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoDocumentosSelecionadosPrompt (
    TicketId NVARCHAR(120) NOT NULL,
    DocumentoId NVARCHAR(80) NOT NULL,
    CONSTRAINT PK_ChamadoDocumentosSelecionadosPrompt PRIMARY KEY (TicketId, DocumentoId),
    CONSTRAINT FK_ChamadoDocumentosSelecionadosPrompt_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE,
    CONSTRAINT FK_ChamadoDocumentosSelecionadosPrompt_Documentos FOREIGN KEY (DocumentoId) REFERENCES dbo.DocumentosFuncionais (DocumentoId)
  );
END
GO

IF OBJECT_ID('dbo.Bugs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Bugs (
    BugId NVARCHAR(120) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NULL,
    Titulo NVARCHAR(300) NOT NULL,
    ComportamentoEsperado NVARCHAR(MAX) NULL,
    ComportamentoObtido NVARCHAR(MAX) NULL,
    Severidade NVARCHAR(30) NOT NULL,
    Prioridade NVARCHAR(30) NOT NULL,
    StatusBug NVARCHAR(40) NOT NULL,
    ProjetoId INT NULL,
    ModuloId INT NULL,
    AreaId INT NULL,
    Ambiente NVARCHAR(120) NULL,
    Versao NVARCHAR(120) NULL,
    Origem NVARCHAR(80) NULL,
    BaseReferencia NVARCHAR(MAX) NULL,
    AccessUrl NVARCHAR(500) NULL,
    UsuarioAcesso NVARCHAR(150) NULL,
    SenhaAcesso NVARCHAR(150) NULL,
    EmpresaCodigo NVARCHAR(80) NULL,
    UnidadeCodigo NVARCHAR(80) NULL,
    BranchName NVARCHAR(255) NULL,
    ChangelogDev NVARCHAR(MAX) NULL,
    DescricaoProblemaChamado NVARCHAR(MAX) NULL,
    AnaliseInicial NVARCHAR(MAX) NULL,
    DocumentoBaseNome NVARCHAR(255) NULL,
    CreatedByUserId NVARCHAR(120) NULL,
    UpdatedByUserId NVARCHAR(120) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_Bugs_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_Bugs_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_Bugs_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId),
    CONSTRAINT FK_Bugs_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_Bugs_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id),
    CONSTRAINT FK_Bugs_Areas FOREIGN KEY (AreaId) REFERENCES dbo.Areas (Id)
  );

  CREATE INDEX IX_Bugs_TicketId ON dbo.Bugs (TicketId);
  CREATE INDEX IX_Bugs_ProjetoModulo ON dbo.Bugs (ProjetoId, ModuloId);
END
GO

IF COL_LENGTH('dbo.Bugs', 'CreatedByUserId') IS NULL
BEGIN
  ALTER TABLE dbo.Bugs ADD CreatedByUserId NVARCHAR(120) NULL;
END
GO

IF COL_LENGTH('dbo.Bugs', 'UpdatedByUserId') IS NULL
BEGIN
  ALTER TABLE dbo.Bugs ADD UpdatedByUserId NVARCHAR(120) NULL;
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_Bugs_CreatedByUserId'
    AND object_id = OBJECT_ID('dbo.Bugs')
)
BEGIN
  CREATE INDEX IX_Bugs_CreatedByUserId ON dbo.Bugs (CreatedByUserId);
END
GO

IF OBJECT_ID('dbo.BugPassosReproducao', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.BugPassosReproducao (
    PassoId NVARCHAR(120) NOT NULL PRIMARY KEY,
    BugId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL,
    DescricaoPasso NVARCHAR(MAX) NOT NULL,
    ResultadoObservado NVARCHAR(MAX) NULL,
    CONSTRAINT FK_BugPassosReproducao_Bugs FOREIGN KEY (BugId) REFERENCES dbo.Bugs (BugId) ON DELETE CASCADE
  );

  CREATE INDEX IX_BugPassosReproducao_BugId ON dbo.BugPassosReproducao (BugId, Ordem);
END
GO

IF OBJECT_ID('dbo.BugQuadros', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.BugQuadros (
    QuadroId NVARCHAR(120) NOT NULL PRIMARY KEY,
    BugId NVARCHAR(120) NOT NULL,
    Nome NVARCHAR(255) NOT NULL,
    TimestampLabel NVARCHAR(50) NULL,
    Descricao NVARCHAR(MAX) NULL,
    FileName NVARCHAR(255) NULL,
    DownloadUrl NVARCHAR(500) NULL,
    CaminhoStorage NVARCHAR(500) NULL,
    PersistedAt DATETIME2(0) NULL,
    OrdemExibicao INT NOT NULL CONSTRAINT DF_BugQuadros_OrdemExibicao DEFAULT (0),
    AnnotationsJson NVARCHAR(MAX) NULL,
    EditHistoryJson NVARCHAR(MAX) NULL,
    CONSTRAINT FK_BugQuadros_Bugs FOREIGN KEY (BugId) REFERENCES dbo.Bugs (BugId) ON DELETE CASCADE
  );

  CREATE INDEX IX_BugQuadros_BugId ON dbo.BugQuadros (BugId, OrdemExibicao);
END
GO

IF OBJECT_ID('dbo.HistoricoTestes', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.HistoricoTestes (
    HistoricoId NVARCHAR(120) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    BugId NVARCHAR(120) NULL,
    ProjetoId INT NULL,
    ModuloPrincipalId INT NULL,
    AreaId INT NULL,
    PortalAreaNome NVARCHAR(120) NULL,
    FluxoCenario NVARCHAR(300) NOT NULL,
    ResumoProblema NVARCHAR(MAX) NULL,
    ComportamentoEsperado NVARCHAR(MAX) NULL,
    ComportamentoObtido NVARCHAR(MAX) NULL,
    ResultadoFinal NVARCHAR(40) NOT NULL,
    Criticidade NVARCHAR(30) NOT NULL,
    TemAutomacao BIT NOT NULL CONSTRAINT DF_HistoricoTestes_TemAutomacao DEFAULT (0),
    FrameworkAutomacao NVARCHAR(50) NULL,
    CaminhoSpec NVARCHAR(500) NULL,
    PalavraChaveBusca NVARCHAR(MAX) NULL,
    CreatedByUserId NVARCHAR(120) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_HistoricoTestes_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_HistoricoTestes_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId),
    CONSTRAINT FK_HistoricoTestes_Bugs FOREIGN KEY (BugId) REFERENCES dbo.Bugs (BugId),
    CONSTRAINT FK_HistoricoTestes_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_HistoricoTestes_Modulos FOREIGN KEY (ModuloPrincipalId) REFERENCES dbo.Modulos (Id),
    CONSTRAINT FK_HistoricoTestes_Areas FOREIGN KEY (AreaId) REFERENCES dbo.Areas (Id)
  );

  CREATE INDEX IX_HistoricoTestes_ProjetoModuloArea ON dbo.HistoricoTestes (ProjetoId, ModuloPrincipalId, AreaId);
  CREATE INDEX IX_HistoricoTestes_TicketId ON dbo.HistoricoTestes (TicketId);
END
GO

IF COL_LENGTH('dbo.HistoricoTestes', 'CreatedByUserId') IS NULL
BEGIN
  ALTER TABLE dbo.HistoricoTestes ADD CreatedByUserId NVARCHAR(120) NULL;
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_HistoricoTestes_CreatedByUserId'
    AND object_id = OBJECT_ID('dbo.HistoricoTestes')
)
BEGIN
  CREATE INDEX IX_HistoricoTestes_CreatedByUserId ON dbo.HistoricoTestes (CreatedByUserId);
END
GO

IF OBJECT_ID('dbo.HistoricoTesteModulosImpactados', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.HistoricoTesteModulosImpactados (
    HistoricoId NVARCHAR(120) NOT NULL,
    ModuloId INT NOT NULL,
    CONSTRAINT PK_HistoricoTesteModulosImpactados PRIMARY KEY (HistoricoId, ModuloId),
    CONSTRAINT FK_HistoricoTesteModulosImpactados_Historico FOREIGN KEY (HistoricoId) REFERENCES dbo.HistoricoTestes (HistoricoId) ON DELETE CASCADE,
    CONSTRAINT FK_HistoricoTesteModulosImpactados_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );
END
GO

IF OBJECT_ID('dbo.HistoricoTesteTags', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.HistoricoTesteTags (
    HistoricoId NVARCHAR(120) NOT NULL,
    Tag NVARCHAR(120) NOT NULL,
    CONSTRAINT PK_HistoricoTesteTags PRIMARY KEY (HistoricoId, Tag),
    CONSTRAINT FK_HistoricoTesteTags_Historico FOREIGN KEY (HistoricoId) REFERENCES dbo.HistoricoTestes (HistoricoId) ON DELETE CASCADE
  );
END
GO

IF OBJECT_ID('dbo.HistoricoTesteQuadros', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.HistoricoTesteQuadros (
    HistoricoId NVARCHAR(120) NOT NULL,
    QuadroId NVARCHAR(120) NOT NULL,
    OrigemQuadro NVARCHAR(20) NOT NULL,
    FileName NVARCHAR(255) NULL,
    DownloadUrl NVARCHAR(500) NULL,
    CaminhoStorage NVARCHAR(500) NULL,
    Descricao NVARCHAR(MAX) NULL,
    CONSTRAINT PK_HistoricoTesteQuadros PRIMARY KEY (HistoricoId, QuadroId),
    CONSTRAINT FK_HistoricoTesteQuadros_Historico FOREIGN KEY (HistoricoId) REFERENCES dbo.HistoricoTestes (HistoricoId) ON DELETE CASCADE
  );
END
GO

IF OBJECT_ID('dbo.ChamadoPromptsIA', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ChamadoPromptsIA (
    Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    TicketId NVARCHAR(120) NOT NULL,
    ModoPrompt NVARCHAR(80) NOT NULL,
    PromptGerado NVARCHAR(MAX) NOT NULL,
    RespostaColada NVARCHAR(MAX) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoPromptsIA_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_ChamadoPromptsIA_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_ChamadoPromptsIA_Chamados FOREIGN KEY (TicketId) REFERENCES dbo.Chamados (TicketId) ON DELETE CASCADE
  );

  CREATE INDEX IX_ChamadoPromptsIA_TicketId ON dbo.ChamadoPromptsIA (TicketId, DataCriacao DESC);
END
GO

IF OBJECT_ID('dbo.BugPromptsIA', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.BugPromptsIA (
    Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    BugId NVARCHAR(120) NOT NULL,
    ModoPrompt NVARCHAR(80) NOT NULL,
    PromptGerado NVARCHAR(MAX) NOT NULL,
    RespostaColada NVARCHAR(MAX) NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_BugPromptsIA_DataCriacao DEFAULT (SYSDATETIME()),
    DataAtualizacao DATETIME2(0) NOT NULL CONSTRAINT DF_BugPromptsIA_DataAtualizacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_BugPromptsIA_Bugs FOREIGN KEY (BugId) REFERENCES dbo.Bugs (BugId) ON DELETE CASCADE
  );
END
GO

IF OBJECT_ID('dbo.HistoricoRelacionamentos', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.HistoricoRelacionamentos (
    Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    HistoricoOrigemId NVARCHAR(120) NOT NULL,
    HistoricoRelacionadoId NVARCHAR(120) NOT NULL,
    TipoRelacionamento NVARCHAR(60) NOT NULL,
    DataCriacao DATETIME2(0) NOT NULL CONSTRAINT DF_HistoricoRelacionamentos_DataCriacao DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_HistoricoRelacionamentos_Origem FOREIGN KEY (HistoricoOrigemId) REFERENCES dbo.HistoricoTestes (HistoricoId) ON DELETE CASCADE,
    CONSTRAINT FK_HistoricoRelacionamentos_Relacionado FOREIGN KEY (HistoricoRelacionadoId) REFERENCES dbo.HistoricoTestes (HistoricoId),
    CONSTRAINT CK_HistoricoRelacionamentos_Diferentes CHECK (HistoricoOrigemId <> HistoricoRelacionadoId)
  );

  CREATE INDEX IX_HistoricoRelacionamentos_Origem ON dbo.HistoricoRelacionamentos (HistoricoOrigemId);
END
GO

IF OBJECT_ID('dbo.TestPlans', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.TestPlans (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    Titulo NVARCHAR(250) NOT NULL,
    Objetivo NVARCHAR(MAX) NULL,
    ProjetoId INT NOT NULL,
    ModuloId INT NOT NULL,
    AreaId INT NULL,
    ChamadoIdOrigem NVARCHAR(120) NULL,
    BugIdOrigem NVARCHAR(120) NULL,
    Tipo NVARCHAR(80) NULL,
    Criticidade NVARCHAR(30) NULL,
    IncluirEmRegressao BIT NOT NULL CONSTRAINT DF_TestPlans_IncluirEmRegressao DEFAULT (0),
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_TestPlans_Status DEFAULT ('rascunho'),
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_TestPlans_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_TestPlans_AtualizadoEm DEFAULT (SYSDATETIME()),
    FinalizadoEm DATETIME2(0) NULL,
    CONSTRAINT FK_TestPlans_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_TestPlans_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id),
    CONSTRAINT FK_TestPlans_Areas FOREIGN KEY (AreaId) REFERENCES dbo.Areas (Id),
    CONSTRAINT FK_TestPlans_Chamados FOREIGN KEY (ChamadoIdOrigem) REFERENCES dbo.Chamados (TicketId)
  );

  CREATE INDEX IX_TestPlans_ProjetoModulo ON dbo.TestPlans (ProjetoId, ModuloId);
  CREATE INDEX IX_TestPlans_Status ON dbo.TestPlans (Status);
  CREATE INDEX IX_TestPlans_CriadoPorUsuarioId ON dbo.TestPlans (CriadoPorUsuarioId);
END
GO

IF OBJECT_ID('dbo.TestPlanSteps', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.TestPlanSteps (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    TestPlanId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL,
    Acao NVARCHAR(MAX) NOT NULL,
    ResultadoEsperado NVARCHAR(MAX) NOT NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_TestPlanSteps_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_TestPlanSteps_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_TestPlanSteps_TestPlans FOREIGN KEY (TestPlanId) REFERENCES dbo.TestPlans (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_TestPlanSteps_TestPlanId ON dbo.TestPlanSteps (TestPlanId, Ordem);
END
GO

IF OBJECT_ID('dbo.Demandas', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Demandas (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    Titulo NVARCHAR(250) NOT NULL,
    Descricao NVARCHAR(MAX) NULL,
    ProjetoId INT NOT NULL,
    Status NVARCHAR(40) NOT NULL CONSTRAINT DF_Demandas_Status DEFAULT ('Rascunho'),
    Prioridade NVARCHAR(30) NOT NULL CONSTRAINT DF_Demandas_Prioridade DEFAULT ('Media'),
    ResponsavelId NVARCHAR(120) NULL,
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_Demandas_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_Demandas_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_Demandas_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
  );

  CREATE INDEX IX_Demandas_ProjetoId ON dbo.Demandas (ProjetoId);
  CREATE INDEX IX_Demandas_Status ON dbo.Demandas (Status);
  CREATE INDEX IX_Demandas_CriadoPorUsuarioId ON dbo.Demandas (CriadoPorUsuarioId);
END
GO

IF OBJECT_ID('dbo.DemandaTarefas', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.DemandaTarefas (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    DemandaId NVARCHAR(120) NOT NULL,
    Titulo NVARCHAR(250) NOT NULL,
    Descricao NVARCHAR(MAX) NULL,
    PortalId INT NULL,
    AreaId INT NULL,
    ModuloId INT NULL,
    Status NVARCHAR(40) NOT NULL CONSTRAINT DF_DemandaTarefas_Status DEFAULT ('Pendente'),
    Ordem INT NOT NULL CONSTRAINT DF_DemandaTarefas_Ordem DEFAULT (1),
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaTarefas_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaTarefas_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_DemandaTarefas_Demandas FOREIGN KEY (DemandaId) REFERENCES dbo.Demandas (Id) ON DELETE CASCADE,
    CONSTRAINT FK_DemandaTarefas_ProjetoPortais FOREIGN KEY (PortalId) REFERENCES dbo.ProjetoPortais (Id),
    CONSTRAINT FK_DemandaTarefas_Areas FOREIGN KEY (AreaId) REFERENCES dbo.Areas (Id),
    CONSTRAINT FK_DemandaTarefas_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
  );

  CREATE INDEX IX_DemandaTarefas_DemandaId ON dbo.DemandaTarefas (DemandaId, Ordem);
END
GO

IF COL_LENGTH('dbo.DemandaTarefas', 'PortalId') IS NULL
BEGIN
  ALTER TABLE dbo.DemandaTarefas ADD PortalId INT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_DemandaTarefas_ProjetoPortais')
BEGIN
  ALTER TABLE dbo.DemandaTarefas
  ADD CONSTRAINT FK_DemandaTarefas_ProjetoPortais FOREIGN KEY (PortalId) REFERENCES dbo.ProjetoPortais (Id);
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_DemandaTarefas_PortalId'
    AND object_id = OBJECT_ID('dbo.DemandaTarefas')
)
BEGIN
  CREATE INDEX IX_DemandaTarefas_PortalId ON dbo.DemandaTarefas (PortalId);
END
GO

IF OBJECT_ID('dbo.DemandaCenarios', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.DemandaCenarios (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    DemandaId NVARCHAR(120) NOT NULL,
    DemandaTarefaId NVARCHAR(120) NOT NULL,
    Titulo NVARCHAR(250) NOT NULL,
    Descricao NVARCHAR(MAX) NULL,
    Tipo NVARCHAR(20) NOT NULL CONSTRAINT DF_DemandaCenarios_Tipo DEFAULT ('auxiliar'),
    Status NVARCHAR(20) NOT NULL CONSTRAINT DF_DemandaCenarios_Status DEFAULT ('parcial'),
    Observacoes NVARCHAR(MAX) NULL,
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaCenarios_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaCenarios_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_DemandaCenarios_Demandas FOREIGN KEY (DemandaId) REFERENCES dbo.Demandas (Id),
    CONSTRAINT FK_DemandaCenarios_Tarefas FOREIGN KEY (DemandaTarefaId) REFERENCES dbo.DemandaTarefas (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_DemandaCenarios_TarefaId ON dbo.DemandaCenarios (DemandaTarefaId, Tipo, CriadoEm);
  CREATE INDEX IX_DemandaCenarios_DemandaId ON dbo.DemandaCenarios (DemandaId);
END
GO

IF OBJECT_ID('dbo.DemandaCenarioEvidencias', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.DemandaCenarioEvidencias (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    DemandaId NVARCHAR(120) NOT NULL,
    DemandaTarefaId NVARCHAR(120) NOT NULL,
    DemandaCenarioId NVARCHAR(120) NOT NULL,
    NomeArquivo NVARCHAR(260) NOT NULL,
    CaminhoArquivo NVARCHAR(500) NOT NULL,
    TipoArquivo NVARCHAR(120) NULL,
    Legenda NVARCHAR(MAX) NULL,
    Ordem INT NOT NULL CONSTRAINT DF_DemandaCenarioEvidencias_Ordem DEFAULT (1),
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaCenarioEvidencias_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DemandaCenarioEvidencias_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_DemandaCenarioEvidencias_Demandas FOREIGN KEY (DemandaId) REFERENCES dbo.Demandas (Id),
    CONSTRAINT FK_DemandaCenarioEvidencias_Tarefas FOREIGN KEY (DemandaTarefaId) REFERENCES dbo.DemandaTarefas (Id),
    CONSTRAINT FK_DemandaCenarioEvidencias_Cenarios FOREIGN KEY (DemandaCenarioId) REFERENCES dbo.DemandaCenarios (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_DemandaCenarioEvidencias_CenarioId ON dbo.DemandaCenarioEvidencias (DemandaCenarioId, Ordem, CriadoEm);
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
    CONSTRAINT FK_SmartRecorderSessions_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
  );

  CREATE INDEX IX_SmartRecorderSessions_ProjetoId ON dbo.SmartRecorderSessions (ProjetoId, AtualizadoEm DESC);
  CREATE INDEX IX_SmartRecorderSessions_CriadoPorUsuarioId ON dbo.SmartRecorderSessions (CriadoPorUsuarioId);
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

IF COL_LENGTH('dbo.Bugs', 'TicketId') IS NOT NULL
BEGIN
  ALTER TABLE dbo.Bugs ALTER COLUMN TicketId NVARCHAR(120) NULL;
END
GO

IF OBJECT_ID('dbo.database_schemas', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.database_schemas (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Nome NVARCHAR(250) NOT NULL,
    Descricao NVARCHAR(MAX) NULL,
    ProjetoId INT NULL,
    BancoTipo NVARCHAR(40) NOT NULL CONSTRAINT DF_database_schemas_BancoTipo DEFAULT ('generic'),
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_schemas_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_schemas_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_database_schemas_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
  );

  CREATE INDEX IX_database_schemas_Nome ON dbo.database_schemas (Nome);
  CREATE INDEX IX_database_schemas_ProjetoId ON dbo.database_schemas (ProjetoId);
END
GO

IF OBJECT_ID('dbo.database_tables', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.database_tables (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    SchemaId INT NOT NULL,
    NomeTabela NVARCHAR(250) NOT NULL,
    SchemaNome NVARCHAR(120) NULL,
    Descricao NVARCHAR(MAX) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_tables_CriadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_database_tables_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE
  );

  CREATE UNIQUE INDEX UX_database_tables_Schema_Nome ON dbo.database_tables (SchemaId, SchemaNome, NomeTabela);
  CREATE INDEX IX_database_tables_SchemaId ON dbo.database_tables (SchemaId);
END
GO

IF OBJECT_ID('dbo.database_columns', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.database_columns (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    TableId INT NOT NULL,
    NomeColuna NVARCHAR(250) NOT NULL,
    TipoDado NVARCHAR(120) NOT NULL,
    Tamanho INT NULL,
    PermiteNulo BIT NOT NULL CONSTRAINT DF_database_columns_PermiteNulo DEFAULT (1),
    IsPrimaryKey BIT NOT NULL CONSTRAINT DF_database_columns_IsPrimaryKey DEFAULT (0),
    IsForeignKey BIT NOT NULL CONSTRAINT DF_database_columns_IsForeignKey DEFAULT (0),
    OrdinalPosition INT NULL,
    CONSTRAINT FK_database_columns_Table FOREIGN KEY (TableId) REFERENCES dbo.database_tables (Id) ON DELETE CASCADE
  );

  CREATE UNIQUE INDEX UX_database_columns_Table_Nome ON dbo.database_columns (TableId, NomeColuna);
  CREATE INDEX IX_database_columns_TableId ON dbo.database_columns (TableId);
END
GO

IF OBJECT_ID('dbo.database_relationships', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.database_relationships (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    SchemaId INT NOT NULL,
    TabelaOrigemId INT NOT NULL,
    ColunaOrigemId INT NOT NULL,
    TabelaDestinoId INT NOT NULL,
    ColunaDestinoId INT NOT NULL,
    NomeConstraint NVARCHAR(250) NULL,
    TipoRelacao NVARCHAR(80) NULL,
    CONSTRAINT FK_database_relationships_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE,
    CONSTRAINT FK_database_relationships_TabelaOrigem FOREIGN KEY (TabelaOrigemId) REFERENCES dbo.database_tables (Id),
    CONSTRAINT FK_database_relationships_ColunaOrigem FOREIGN KEY (ColunaOrigemId) REFERENCES dbo.database_columns (Id),
    CONSTRAINT FK_database_relationships_TabelaDestino FOREIGN KEY (TabelaDestinoId) REFERENCES dbo.database_tables (Id),
    CONSTRAINT FK_database_relationships_ColunaDestino FOREIGN KEY (ColunaDestinoId) REFERENCES dbo.database_columns (Id)
  );

  CREATE INDEX IX_database_relationships_SchemaId ON dbo.database_relationships (SchemaId);
  CREATE INDEX IX_database_relationships_Origem ON dbo.database_relationships (TabelaOrigemId, ColunaOrigemId);
  CREATE INDEX IX_database_relationships_Destino ON dbo.database_relationships (TabelaDestinoId, ColunaDestinoId);
END
GO

IF OBJECT_ID('dbo.database_imports', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.database_imports (
    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    SchemaId INT NOT NULL,
    NomeArquivo NVARCHAR(260) NOT NULL,
    TipoArquivo NVARCHAR(40) NOT NULL,
    Status NVARCHAR(40) NOT NULL,
    MensagemErro NVARCHAR(MAX) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_imports_CriadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_database_imports_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_database_imports_SchemaId ON dbo.database_imports (SchemaId, CriadoEm DESC);
END
GO

IF OBJECT_ID('dbo.SqlQualityAnalyses', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SqlQualityAnalyses (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    ProjetoId INT NOT NULL,
    SchemaId INT NULL,
    Nome NVARCHAR(250) NOT NULL,
    Ambiente NVARCHAR(40) NOT NULL,
    Origem NVARCHAR(80) NOT NULL,
    ConsultaCapturada NVARCHAR(MAX) NOT NULL,
    MetricasCapturadas NVARCHAR(MAX) NULL,
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityAnalyses_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityAnalyses_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_SqlQualityAnalyses_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_SqlQualityAnalyses_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id)
  );

  CREATE INDEX IX_SqlQualityAnalyses_ProjetoAmbiente ON dbo.SqlQualityAnalyses (ProjetoId, Ambiente, AtualizadoEm DESC);
  CREATE INDEX IX_SqlQualityAnalyses_CriadoPorUsuarioId ON dbo.SqlQualityAnalyses (CriadoPorUsuarioId);
END
GO

IF OBJECT_ID('dbo.SqlQualityQueries', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SqlQualityQueries (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    AnalysisId NVARCHAR(120) NOT NULL,
    Ordem INT NOT NULL,
    RawSql NVARCHAR(MAX) NOT NULL,
    NormalizedSql NVARCHAR(MAX) NOT NULL,
    QueryType NVARCHAR(20) NOT NULL,
    MainObjectName NVARCHAR(250) NULL,
    DurationMs FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_DurationMs DEFAULT (0),
    CpuMs FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_CpuMs DEFAULT (0),
    Reads FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_Reads DEFAULT (0),
    Writes FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_Writes DEFAULT (0),
    RiskLevel NVARCHAR(20) NOT NULL,
    CONSTRAINT FK_SqlQualityQueries_Analysis FOREIGN KEY (AnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_SqlQualityQueries_AnalysisId ON dbo.SqlQualityQueries (AnalysisId, Ordem);
  CREATE INDEX IX_SqlQualityQueries_RiskLevel ON dbo.SqlQualityQueries (RiskLevel);
END
GO

IF OBJECT_ID('dbo.SqlQualityFindings', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SqlQualityFindings (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    QueryId NVARCHAR(120) NOT NULL,
    FindingType NVARCHAR(80) NOT NULL,
    Severity NVARCHAR(20) NOT NULL,
    FieldName NVARCHAR(250) NULL,
    ExpectedType NVARCHAR(120) NULL,
    DetectedValue NVARCHAR(500) NULL,
    Message NVARCHAR(MAX) NOT NULL,
    Suggestion NVARCHAR(MAX) NULL,
    CONSTRAINT FK_SqlQualityFindings_Query FOREIGN KEY (QueryId) REFERENCES dbo.SqlQualityQueries (Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_SqlQualityFindings_QueryId ON dbo.SqlQualityFindings (QueryId);
  CREATE INDEX IX_SqlQualityFindings_Severity ON dbo.SqlQualityFindings (Severity);
END
GO

IF OBJECT_ID('dbo.SqlQualityComparisons', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SqlQualityComparisons (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    MasterAnalysisId NVARCHAR(120) NOT NULL,
    HotfixAnalysisId NVARCHAR(120) NOT NULL,
    MasterQueryId NVARCHAR(120) NOT NULL,
    HotfixQueryId NVARCHAR(120) NOT NULL,
    DurationDiffPercent FLOAT NOT NULL,
    ReadsDiffPercent FLOAT NOT NULL,
    CpuDiffPercent FLOAT NOT NULL,
    Status NVARCHAR(20) NOT NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityComparisons_CriadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_SqlQualityComparisons_MasterAnalysis FOREIGN KEY (MasterAnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id),
    CONSTRAINT FK_SqlQualityComparisons_HotfixAnalysis FOREIGN KEY (HotfixAnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id),
    CONSTRAINT FK_SqlQualityComparisons_MasterQuery FOREIGN KEY (MasterQueryId) REFERENCES dbo.SqlQualityQueries (Id),
    CONSTRAINT FK_SqlQualityComparisons_HotfixQuery FOREIGN KEY (HotfixQueryId) REFERENCES dbo.SqlQualityQueries (Id)
  );

  CREATE INDEX IX_SqlQualityComparisons_Analyses ON dbo.SqlQualityComparisons (MasterAnalysisId, HotfixAnalysisId);
END
GO

IF OBJECT_ID('dbo.SqlQualityCaptureSessions', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.SqlQualityCaptureSessions (
    Id NVARCHAR(120) NOT NULL PRIMARY KEY,
    ProjetoId INT NULL,
    Nome NVARCHAR(250) NOT NULL,
    Ambiente NVARCHAR(40) NOT NULL,
    DatabaseName NVARCHAR(128) NOT NULL,
    MinimumDurationMs INT NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_MinimumDurationMs DEFAULT (0),
    Status NVARCHAR(20) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_Status DEFAULT ('recording'),
    StartedAt DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_StartedAt DEFAULT (SYSDATETIME()),
    FinishedAt DATETIME2(0) NULL,
    RawSql NVARCHAR(MAX) NULL,
    RawMetrics NVARCHAR(MAX) NULL,
    AnalysisId NVARCHAR(120) NULL,
    CriadoPorUsuarioId NVARCHAR(120) NULL,
    CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_CriadoEm DEFAULT (SYSDATETIME()),
    AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_AtualizadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT FK_SqlQualityCaptureSessions_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
    CONSTRAINT FK_SqlQualityCaptureSessions_Analysis FOREIGN KEY (AnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id) ON DELETE SET NULL
  );

  CREATE INDEX IX_SqlQualityCaptureSessions_Status ON dbo.SqlQualityCaptureSessions (Status, StartedAt DESC);
  CREATE INDEX IX_SqlQualityCaptureSessions_CriadoPorUsuarioId ON dbo.SqlQualityCaptureSessions (CriadoPorUsuarioId);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Areas WHERE Nome = 'App web')
  INSERT INTO dbo.Areas (Nome) VALUES ('App web');
IF NOT EXISTS (SELECT 1 FROM dbo.Areas WHERE Nome = 'Checkout')
  INSERT INTO dbo.Areas (Nome) VALUES ('Checkout');
IF NOT EXISTS (SELECT 1 FROM dbo.Areas WHERE Nome = 'API publica')
  INSERT INTO dbo.Areas (Nome) VALUES ('API publica');
IF NOT EXISTS (SELECT 1 FROM dbo.Areas WHERE Nome = 'Painel admin')
  INSERT INTO dbo.Areas (Nome) VALUES ('Painel admin');
GO
