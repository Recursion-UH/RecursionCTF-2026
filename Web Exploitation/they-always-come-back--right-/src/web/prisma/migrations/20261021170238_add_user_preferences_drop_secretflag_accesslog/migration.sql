/*
  Warnings:

  - You are about to drop the column `accessLog` on the `SecretFlag` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "SecretFlag" DROP COLUMN "accessLog";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "preferences" JSONB NOT NULL DEFAULT '{}';
